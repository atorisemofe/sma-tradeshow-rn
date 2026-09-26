//  ScannerModule.swift
//  React Native native module wrapping the StarSCAN iOS SDK (StarSCAN.framework 1.0.1) for Star BLE
//  barcode scanners (BSH-32B). JS name: NativeModules.StarScannerModule.
//
//  Contract (identical on Android, see src/native/ScannerNativeModule.ts):
//  - Events: ScannerBarcodeReceived {data, symbology, timestamp}, ScannerConnectionChange {status, device?},
//    ScannerError {code, message, recoverable}, ScannerDeviceFound {id, name, connectionType}.
//  - Status strings: DISCONNECTED | SCANNING | CONNECTING | CONNECTED | ERROR. Symbology is always
//    "UNKNOWN" (the SDK doesn't report one; AIM prefixes come later).
//  - Promise rejections carry a ScannerErrorCode as `code`; `recoverable` travels in `userInfo`.
//
//  How the SDK works (see docs/phase3c0-scanner-sdk-analysis.md):
//  - There is no device list. `startScanAndConnect()` scans while the iPad shows a pairing barcode; the
//    scanner reads it and the SDK connects (`onStartConnecting` → `onPeripheralReady`). Scanning never
//    stops by itself, so this module calls `stopScan()` as soon as a scanner is ready, on timeout, when
//    the pairing screen closes and in `invalidate()`.
//  - The SDK reconnects known scanners by itself. The module remembers the scanner JS asked for
//    (`targetId`) and adopts it whenever the SDK reports it ready, so a scanner switched on later, or
//    one that drops and comes back, becomes CONNECTED without JS doing anything.
//  - `disconnect()` is a *soft* disconnect: the module stops delivering scans and forgets `targetId`,
//    but does not call `clearConnect`, because that erases the SDK's pairing and the user would have to
//    scan the pairing barcode again. This matches the app rule "Disconnect keeps the pairing".
//  - One active scanner at a time. Other scanners the SDK holds are ignored.
//
//  The framework is arm64 device-only (no simulator slice). On the simulator this file compiles to a
//  stub that rejects NOT_AVAILABLE, and the JS side uses the mock (DeviceInfo.isEmulator).
//
//  All state is touched on the main queue.

import CoreBluetooth
import Foundation
import React
import UIKit
#if !targetEnvironment(simulator)
import StarSCAN
#endif

@objc(StarScannerModule)
final class ScannerModule: RCTEventEmitter {

  // MARK: - Contract constants

  private enum Event {
    static let barcodeReceived = "ScannerBarcodeReceived"
    static let connectionChange = "ScannerConnectionChange"
    static let error = "ScannerError"
    static let deviceFound = "ScannerDeviceFound"
    static let all = [barcodeReceived, connectionChange, error, deviceFound]
  }

  private enum Status {
    static let disconnected = "DISCONNECTED"
    static let scanning = "SCANNING"
    static let connecting = "CONNECTING"
    static let connected = "CONNECTED"
  }

  /// Mirrors RECOVERABLE in src/services/scanners/scannerErrors.ts.
  private static let recoverableCodes: Set<String> = [
    "BLUETOOTH_OFF", "USB_PERMISSION_DENIED", "USB_DEVICE_NOT_FOUND", "OPEN_FAILED",
    "CONNECTION_LOST", "PAIRING_TIMEOUT",
  ]

  private static let sdkVersion = "StarSCAN 1.0.1"
  /// How long `connect` waits for the SDK to (re)connect a known scanner before rejecting.
  private static let connectTimeout: TimeInterval = 15
  /// How long `getBluetoothState` waits for CoreBluetooth to leave `.unknown` (first launch prompt).
  private static let bluetoothStateTimeout: TimeInterval = 1.5
  /// Grace period after start-up after which the SDK's central is assumed ready even if it never
  /// called `centralManagerDidUpdateState` on our delegate.
  private static let sdkReadyGrace: TimeInterval = 1.0

  // MARK: - State shared by device and simulator builds (main queue only)

  private var hasListeners = false
  private var central: CBCentralManager?
  private var pendingBluetoothState: [RCTPromiseResolveBlock] = []

  // MARK: - RCTEventEmitter

  // Needs `override`: the RN 0.87 headers expose requiresMainQueueSetup on RCTEventEmitter (verified in Xcode).
  @objc override static func requiresMainQueueSetup() -> Bool { false }

  override func supportedEvents() -> [String] { Event.all }

  override func startObserving() {
    DispatchQueue.main.async { self.hasListeners = true }
  }

  override func stopObserving() {
    DispatchQueue.main.async { self.hasListeners = false }
  }

  override func invalidate() {
    // Called on the module queue; RN drops its reference right after, so capture strongly.
    if Thread.isMainThread {
      tearDown()
    } else {
      DispatchQueue.main.async { self.tearDown() }
    }
    super.invalidate()
  }

  // MARK: - Helpers shared by both builds

  private func send(_ name: String, _ body: [String: Any]) {
    guard hasListeners else { return }
    sendEvent(withName: name, body: body)
  }

  private func emitError(_ code: String, _ message: String) {
    send(Event.error, [
      "code": code, "message": message, "recoverable": Self.recoverableCodes.contains(code),
    ])
  }

  private func reject(_ reject: RCTPromiseRejectBlock, _ code: String, _ message: String) {
    let userInfo: [String: Any] = ["code": code, "recoverable": Self.recoverableCodes.contains(code)]
    reject(code, message, NSError(domain: "StarScannerModule", code: 0, userInfo: userInfo))
  }

  private func ensureCentral() -> CBCentralManager {
    if let central = central { return central }
    let created = CBCentralManager(delegate: self, queue: .main,
                                   options: [CBCentralManagerOptionShowPowerAlertKey: false])
    central = created
    return created
  }

  private static func name(of state: CBManagerState) -> String {
    switch state {
    case .poweredOn: return "poweredOn"
    case .poweredOff: return "poweredOff"
    case .unauthorized: return "unauthorized"
    case .unsupported: return "unsupported"
    default: return "unknown"
    }
  }

  /// A hard Bluetooth failure, or `nil` when usable / still starting.
  private static func bluetoothFailure(_ state: CBManagerState) -> (code: String, message: String)? {
    switch state {
    case .poweredOff: return ("BLUETOOTH_OFF", "Bluetooth is powered off")
    case .unauthorized: return ("BLUETOOTH_UNAUTHORIZED", "Bluetooth access denied")
    case .unsupported: return ("BLUETOOTH_UNSUPPORTED", "Bluetooth LE unsupported")
    default: return nil
    }
  }

  private func flushBluetoothState() {
    guard !pendingBluetoothState.isEmpty, let central = central else { return }
    resolveBluetoothWaiters(Self.name(of: central.state))
  }

  private func resolveBluetoothWaiters(_ state: String) {
    let waiting = pendingBluetoothState
    pendingBluetoothState = []
    waiting.forEach { $0(state) }
  }

  // MARK: - Exported methods (shared)

  @objc(getBluetoothState:rejecter:)
  func getBluetoothState(_ resolve: @escaping RCTPromiseResolveBlock,
                         rejecter reject: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      let state = self.ensureCentral().state
      if state != .unknown && state != .resetting {
        return resolve(Self.name(of: state))
      }
      // First call triggers the permission prompt; answer once CoreBluetooth reports a real state.
      self.pendingBluetoothState.append(resolve)
      DispatchQueue.main.asyncAfter(deadline: .now() + Self.bluetoothStateTimeout) { [weak self] in
        self?.flushBluetoothState()
      }
    }
  }

  @objc(getSdkVersion:rejecter:)
  func getSdkVersion(_ resolve: @escaping RCTPromiseResolveBlock,
                     rejecter reject: @escaping RCTPromiseRejectBlock) {
    resolve(Self.sdkVersion)
  }

  #if targetEnvironment(simulator)

  // MARK: - Simulator stub (StarSCAN has no simulator slice)

  private func notAvailable(_ reject: RCTPromiseRejectBlock) {
    self.reject(reject, "NOT_AVAILABLE", "StarSCAN is not available on the iOS Simulator")
  }

  @objc(startDiscovery:resolver:rejecter:)
  func startDiscovery(_ timeoutMs: NSNumber, resolver resolve: @escaping RCTPromiseResolveBlock,
                      rejecter reject: @escaping RCTPromiseRejectBlock) { notAvailable(reject) }

  @objc(stopDiscovery:rejecter:)
  func stopDiscovery(_ resolve: @escaping RCTPromiseResolveBlock,
                     rejecter reject: @escaping RCTPromiseRejectBlock) { resolve(nil) }

  @objc(connect:resolver:rejecter:)
  func connect(_ deviceId: String, resolver resolve: @escaping RCTPromiseResolveBlock,
               rejecter reject: @escaping RCTPromiseRejectBlock) { notAvailable(reject) }

  @objc(disconnect:rejecter:)
  func disconnect(_ resolve: @escaping RCTPromiseResolveBlock,
                  rejecter reject: @escaping RCTPromiseRejectBlock) { resolve(nil) }

  @objc(getPairedScanners:rejecter:)
  func getPairedScanners(_ resolve: @escaping RCTPromiseResolveBlock,
                         rejecter reject: @escaping RCTPromiseRejectBlock) { resolve([]) }

  @objc(getPairingImage:resolver:rejecter:)
  func getPairingImage(_ type: String, resolver resolve: @escaping RCTPromiseResolveBlock,
                       rejecter reject: @escaping RCTPromiseRejectBlock) { notAvailable(reject) }

  private func tearDown() {
    resolveBluetoothWaiters("unknown")
    central?.delegate = nil
    central = nil
  }

  #else

  // MARK: - Device state (main queue only)

  private typealias Pending = (resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock)

  /// `StarSCANCentral.instance` is a process-wide singleton: launch it once per process, not per
  /// module instance (a JS reload creates a new module).
  private static var sdkLaunched = false
  private var sdkStarted = false
  /// The SDK's own central reported poweredOn (or the grace period passed).
  private var sdkReady = false

  /// Scanner JS wants (last `connect`). Adopted whenever the SDK reports it ready.
  private var targetId: UUID?
  /// Scanner currently delivering scans. `StarSCANPeripheral.peripheralDelegate` is weak; the SDK holds
  /// the peripheral, and we hold it too so it survives while active.
  private var active: StarSCANPeripheral?
  /// Every peripheral the SDK reported ready, by id — the exact instances the SDK delivers scans
  /// through. `getControllablePeripherals()` may hand out other wrapper instances, so the delegate is
  /// set on these and scans are matched by identifier, never by object identity.
  private var ready: [UUID: StarSCANPeripheral] = [:]

  // Discovery (pairing window)
  private var discovery: Pending?
  private var discoveryTimer: DispatchWorkItem?
  private var scanWanted = false
  /// Peripherals the SDK started connecting because they read the pairing code (not reconnects).
  private var freshlyPaired: Set<UUID> = []
  /// Scanners the SDK already knew when the pairing window opened (their reconnects are not pairings).
  private var knownAtDiscoveryStart: Set<UUID> = []

  // Connect
  private var pendingConnect: (id: UUID, token: UUID, pending: Pending)?

  // MARK: - SDK start-up

  /// Starts the SDK once (its start-up hook normally lives in the AppDelegate; calling it here avoids
  /// editing AppDelegate). Our delegate is set first so we see its first state update.
  private func startSdk() {
    _ = ensureCentral()
    guard !sdkStarted else { return }
    sdkStarted = true
    let sdk = StarSCANCentral.instance
    sdk.centralDelegate = self
    if !Self.sdkLaunched {
      Self.sdkLaunched = true
      sdk.application(UIApplication.shared, didFinishLaunchingWithOptions: nil)
    }
    DispatchQueue.main.asyncAfter(deadline: .now() + Self.sdkReadyGrace) { [weak self] in
      guard let self = self, !self.sdkReady, self.central?.state == .poweredOn else { return }
      self.sdkReady = true
      self.applyScanning()
    }
  }

  /// Starts or stops the SDK's pairing scan to match `scanWanted` (deferred until the SDK is ready).
  private func applyScanning() {
    guard sdkStarted else { return }
    if scanWanted {
      if sdkReady { StarSCANCentral.instance.startScanAndConnect() }
    } else {
      StarSCANCentral.instance.stopScan()
    }
  }

  private static func deviceInfo(id: UUID, name: String?) -> [String: Any] {
    ["id": id.uuidString, "name": (name?.isEmpty == false ? name! : "Star Scanner"),
     "connectionType": "BLE"]
  }

  private static func deviceInfo(_ peripheral: StarSCANPeripheral) -> [String: Any] {
    deviceInfo(id: peripheral.identifier, name: peripheral.name)
  }

  private func emitStatus(_ status: String, device: [String: Any]? = nil) {
    var body: [String: Any] = ["status": status]
    if let device = device { body["device"] = device }
    send(Event.connectionChange, body)
  }

  // MARK: - Exported methods (device)

  @objc(startDiscovery:resolver:rejecter:)
  func startDiscovery(_ timeoutMs: NSNumber, resolver resolve: @escaping RCTPromiseResolveBlock,
                      rejecter reject: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      self.startSdk()
      self.finishDiscovery(with: []) // A new pairing window supersedes a running one.
      if let failure = Self.bluetoothFailure(self.ensureCentral().state) {
        return self.reject(reject, failure.code, failure.message)
      }
      self.discovery = (resolve, reject)
      self.freshlyPaired = []
      let sdk = StarSCANCentral.instance
      self.knownAtDiscoveryStart = Set(sdk.getReconnectPeripherals())
        .union(sdk.getControllablePeripherals().map { $0.identifier })
      let timer = DispatchWorkItem { [weak self] in
        guard let self = self, let pending = self.discovery else { return }
        self.discovery = nil
        self.stopPairingScan()
        self.reject(pending.reject, "PAIRING_TIMEOUT", "No scanner read the pairing code")
      }
      self.discoveryTimer = timer
      DispatchQueue.main.asyncAfter(deadline: .now() + timeoutMs.doubleValue / 1000, execute: timer)
      self.scanWanted = true
      self.applyScanning()
      if self.active == nil { self.emitStatus(Status.scanning) }
    }
  }

  @objc(stopDiscovery:rejecter:)
  func stopDiscovery(_ resolve: @escaping RCTPromiseResolveBlock,
                     rejecter reject: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      self.finishDiscovery(with: [])
      resolve(nil)
    }
  }

  @objc(connect:resolver:rejecter:)
  func connect(_ deviceId: String, resolver resolve: @escaping RCTPromiseResolveBlock,
               rejecter reject: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      self.startSdk()
      guard let id = UUID(uuidString: deviceId) else {
        return self.reject(reject, "USB_DEVICE_NOT_FOUND", "Not a StarSCAN Bluetooth scanner: \(deviceId)")
      }
      if let failure = Self.bluetoothFailure(self.ensureCentral().state) {
        return self.reject(reject, failure.code, failure.message)
      }
      self.cancelPendingConnect(code: "UNEXPECTED", message: "Superseded by a new connect")
      if let current = self.active, current.identifier != id { self.release(current) }
      self.targetId = id

      // Already connected by the SDK (e.g. just paired, or reconnected at launch).
      if let known = self.ready[id], known.isReady {
        self.adopt(known)
        return resolve(nil)
      }
      if let controllable = StarSCANCentral.instance.getControllablePeripherals()
        .first(where: { $0.identifier == id && $0.isReady }) {
        self.adopt(controllable)
        return resolve(nil)
      }

      // Otherwise wait for the SDK: it reconnects known scanners by itself, and a scanner paired in
      // iOS Settings can be taken over with useSystemConnectedPeripheral.
      let known = StarSCANCentral.instance.getReconnectPeripherals().contains(id)
      if !known && !StarSCANCentral.instance.useSystemConnectedPeripheral(nil, id) {
        // Neither remembered by the SDK nor connected in iOS Settings: it must be paired again.
        // targetId stays set in case the SDK connects it anyway.
        return self.reject(reject, "CONNECTION_LOST", "Scanner is not paired with this iPad — pair it again")
      }
      let token = UUID()
      self.pendingConnect = (id, token, (resolve, reject))
      // No device in the payload: the adapter keeps the saved name (the SDK doesn't know it yet).
      self.emitStatus(Status.connecting)
      DispatchQueue.main.asyncAfter(deadline: .now() + Self.connectTimeout) { [weak self] in
        guard let self = self, let pending = self.pendingConnect, pending.token == token else { return }
        self.pendingConnect = nil
        // targetId stays set: if the scanner comes back later it is adopted and reported CONNECTED.
        self.reject(pending.pending.reject, "CONNECTION_LOST", "Scanner is not reachable (is it switched on?)")
      }
    }
  }

  @objc(disconnect:rejecter:)
  func disconnect(_ resolve: @escaping RCTPromiseResolveBlock,
                  rejecter reject: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      self.cancelPendingConnect(code: "UNEXPECTED", message: "Disconnected")
      self.targetId = nil
      if let current = self.active { self.release(current) }
      self.emitStatus(Status.disconnected)
      resolve(nil)
    }
  }

  /// Scanners the SDK has connected to this iPad right now (already paired: no pairing code needed).
  /// Starts the SDK, which then reconnects remembered scanners; each one that becomes ready is also
  /// announced with ScannerDeviceFound so the pairing screen can refresh.
  @objc(getPairedScanners:rejecter:)
  func getPairedScanners(_ resolve: @escaping RCTPromiseResolveBlock,
                         rejecter reject: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      self.startSdk()
      var byId: [UUID: StarSCANPeripheral] = [:]
      for peripheral in StarSCANCentral.instance.getControllablePeripherals() where peripheral.isReady {
        byId[peripheral.identifier] = peripheral
      }
      for (id, peripheral) in self.ready where peripheral.isReady {
        byId[id] = peripheral
      }
      resolve(byId.values.map { Self.deviceInfo($0) })
    }
  }

  @objc(getPairingImage:resolver:rejecter:)
  func getPairingImage(_ type: String, resolver resolve: @escaping RCTPromiseResolveBlock,
                       rejecter reject: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      self.startSdk()
      let sdk = StarSCANCentral.instance
      let image = type == "code128" ? sdk.generateConnectBarCode128() : sdk.generateConnectCodeBitmap()
      guard let png = image?.pngData() else {
        return self.reject(reject, "UNEXPECTED", "Could not generate the pairing barcode")
      }
      resolve(png.base64EncodedString())
    }
  }

  // MARK: - Internals

  private func finishDiscovery(with devices: [[String: Any]]) {
    discoveryTimer?.cancel()
    discoveryTimer = nil
    stopPairingScan()
    if let pending = discovery {
      discovery = nil
      pending.resolve(devices)
    }
  }

  private func stopPairingScan() {
    guard scanWanted else { return }
    scanWanted = false
    applyScanning()
    if active == nil && pendingConnect == nil { emitStatus(Status.disconnected) }
  }

  private func cancelPendingConnect(code: String, message: String) {
    guard let pending = pendingConnect else { return }
    pendingConnect = nil
    reject(pending.pending.reject, code, message)
  }

  private func adopt(_ peripheral: StarSCANPeripheral) {
    active = peripheral
    peripheral.peripheralDelegate = self
    // Also the instance from onPeripheralReady, in case the SDK delivers scans through that one.
    ready[peripheral.identifier]?.peripheralDelegate = self
    emitStatus(Status.connected, device: Self.deviceInfo(peripheral))
  }

  /// Stops delivering this scanner's scans. The delegate is left in place (scans are filtered by id)
  /// so the SDK's own instance never loses it.
  private func release(_ peripheral: StarSCANPeripheral) {
    if active?.identifier == peripheral.identifier { active = nil }
  }

  /// UTF-8 (fallback ISO-8859-1), without trailing CR / LF / NUL suffixes.
  private static func decode(_ data: Data) -> String {
    let text = String(data: data, encoding: .utf8) ?? String(data: data, encoding: .isoLatin1) ?? ""
    return text.trimmingCharacters(in: CharacterSet(charactersIn: "\r\n\0"))
  }

  private func tearDown() {
    resolveBluetoothWaiters("unknown")
    discoveryTimer?.cancel()
    discoveryTimer = nil
    if let pending = discovery {
      discovery = nil
      reject(pending.reject, "NOT_AVAILABLE", "Scanner module was reloaded")
    }
    cancelPendingConnect(code: "NOT_AVAILABLE", message: "Scanner module was reloaded")
    targetId = nil
    if let current = active { release(current) }
    ready = [:]
    if sdkStarted {
      StarSCANCentral.instance.stopScan()
      if StarSCANCentral.instance.centralDelegate === self {
        StarSCANCentral.instance.centralDelegate = nil
      }
    }
    scanWanted = false
    central?.delegate = nil
    central = nil
  }

  #endif
}

// MARK: - CBCentralManagerDelegate (our own manager: Bluetooth state / authorisation only)

// Also satisfies StarSCANCentralDelegate.centralManagerDidUpdateState (same selector), which the SDK
// calls for ITS manager — so one method handles both, told apart by identity.
extension ScannerModule: CBCentralManagerDelegate {
  func centralManagerDidUpdateState(_ central: CBCentralManager) {
    guard central === self.central else {
      #if !targetEnvironment(simulator)
      sdkCentralDidUpdateState(central)
      #endif
      return
    }
    flushBluetoothState()
    #if !targetEnvironment(simulator)
    if central.state == .poweredOn && sdkStarted && !sdkReady {
      // The SDK's manager powers on with ours; don't depend on it forwarding the update.
      DispatchQueue.main.asyncAfter(deadline: .now() + Self.sdkReadyGrace) { [weak self] in
        guard let self = self, !self.sdkReady, self.central?.state == .poweredOn else { return }
        self.sdkReady = true
        self.applyScanning()
      }
    }
    if let failure = Self.bluetoothFailure(central.state) {
      if let pending = discovery {
        discovery = nil
        discoveryTimer?.cancel()
        discoveryTimer = nil
        stopPairingScan()
        reject(pending.reject, failure.code, failure.message)
      }
      cancelPendingConnect(code: failure.code, message: failure.message)
      if active != nil {
        emitError(failure.code, failure.message)
      }
    }
    #endif
  }
}

#if !targetEnvironment(simulator)

// MARK: - StarSCANCentralDelegate

extension ScannerModule: StarSCANCentralDelegate {
  /// The SDK's own manager changed state. Hop to main: the SDK doesn't document its callback queue.
  fileprivate func sdkCentralDidUpdateState(_ central: CBCentralManager) {
    let poweredOn = central.state == .poweredOn
    DispatchQueue.main.async {
      self.sdkReady = poweredOn
      if poweredOn { self.applyScanning() }
    }
  }

  func onStartConnecting(_ peripheral: CBPeripheral, _ reconnect: Bool) {
    let id = peripheral.identifier
    let name = peripheral.name
    DispatchQueue.main.async {
      let info = Self.deviceInfo(id: id, name: name)
      if !reconnect {
        self.freshlyPaired.insert(id)
        self.send(Event.deviceFound, info)
      }
      if id == self.targetId {
        self.emitStatus(Status.connecting, device: info)
      }
    }
  }

  func onPeripheralReady(_ peripheral: StarSCANPeripheral) {
    DispatchQueue.main.async {
      let id = peripheral.identifier
      self.ready[id] = peripheral
      peripheral.peripheralDelegate = self // Scans are filtered by id in onScanDataReceived.
      self.send(Event.deviceFound, Self.deviceInfo(peripheral)) // Lets the pairing screen list it.
      // A scanner that just read the pairing code finishes the pairing window. JS then calls connect.
      if self.discovery != nil
        && (self.freshlyPaired.contains(id) || !self.knownAtDiscoveryStart.contains(id)) {
        self.finishDiscovery(with: [Self.deviceInfo(peripheral)])
      }
      guard id == self.targetId else { return } // Not the scanner JS wants: ignore it.
      self.adopt(peripheral)
      if let pending = self.pendingConnect, pending.id == id {
        self.pendingConnect = nil
        pending.pending.resolve(nil)
      }
    }
  }

  func onPeripheralDidDisconnect(_ peripheral: StarSCANPeripheral) {
    DispatchQueue.main.async {
      self.ready[peripheral.identifier] = nil
      guard let current = self.active, current === peripheral || current.identifier == peripheral.identifier
      else { return }
      let info = Self.deviceInfo(peripheral)
      self.release(current)
      if self.targetId == peripheral.identifier {
        // Unexpected loss: the SDK reconnects by itself; onPeripheralReady re-adopts it.
        self.emitStatus(Status.connecting, device: info)
        self.emitError("CONNECTION_LOST", "Scanner connection lost; reconnecting")
      } else {
        self.emitStatus(Status.disconnected)
      }
    }
  }
}

// MARK: - StarSCANPeripheralDelegate

extension ScannerModule: StarSCANPeripheralDelegate {
  // The SDK checks respondsToSelector("onScanDataReceived::") before calling, so the Objective-C name
  // is spelled out rather than left to @objc inference.
  @objc(onScanDataReceived::)
  func onScanDataReceived(_ peripheral: StarSCANPeripheral, _ data: Data) {
    DispatchQueue.main.async {
      guard self.active?.identifier == peripheral.identifier else { return }
      let text = Self.decode(data)
      guard !text.isEmpty else { return }
      self.send(Event.barcodeReceived, [
        "data": text,
        "symbology": "UNKNOWN",
        "timestamp": Date().timeIntervalSince1970 * 1000,
      ])
    }
  }
}

#endif
