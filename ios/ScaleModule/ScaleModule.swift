//  ScaleModule.swift
//  React Native native module wrapping the StarMgsIO iOS SDK (Ver 1.5.3) for MG-S / MG-T scales.
//
//  Contract (identical on Android, see src/native/ScaleNativeModule.ts):
//  - Events are named after the SDK callbacks: StarMgsIO.onDiscoverScale, .onConnectScale,
//    .onDisconnectScale, .onReadScaleData, .onUpdateSetting, plus .onBluetoothStateChange and .onError.
//  - Enums are sent as the Android SDK's UPPER_SNAKE names (iOS `proper` → "OK").
//  - Errors: { code, message, recoverable, nativeCode?, operation, id? }. Promise rejections carry the
//    same code; `recoverable`/`nativeCode` travel in `userInfo`.
//
//  SDK behaviour this module works around (verified by disassembling StarMgsIO 1.5.3):
//  - `scanForScales` does nothing unless the SDK's OWN CBCentralManager is already powered on, and the
//    SDK never retries. The manager is created on first `STARDeviceManager.shared()`, so we touch
//    `shared()` early and re-issue `scanForScales` every 0.5 s while a scan is wanted (no-op when the
//    SDK is already scanning).
//  - `connectScaleWithIdentifier:` only works for scales found by a scan in the current session, so a
//    saved scale is connected by scanning for it first and connecting when it is discovered.
//
//  All state is touched on the main queue. StarMgsIO doesn't document its callback queue, so every
//  delegate callback hops to main before touching state.

import CoreBluetooth
import Foundation
import React
import StarMgsIO

@objc(StarMgsIOModule)
final class ScaleModule: RCTEventEmitter {

  // MARK: - Contract constants

  private enum Event {
    static let discoverScale = "StarMgsIO.onDiscoverScale"
    static let connectScale = "StarMgsIO.onConnectScale"
    static let disconnectScale = "StarMgsIO.onDisconnectScale"
    static let readScaleData = "StarMgsIO.onReadScaleData"
    static let updateSetting = "StarMgsIO.onUpdateSetting"
    static let bluetoothStateChange = "StarMgsIO.onBluetoothStateChange"
    static let error = "StarMgsIO.onError"
    static let all = [discoverScale, connectScale, disconnectScale, readScaleData, updateSetting,
                      bluetoothStateChange, error]
  }

  private static let sdkErrorDomain = "jp.star-m.starmgsio"

  /// STARErrorCode values (same numbers as the Android SDK's result codes).
  private static let errorCodes: [Int: String] = [
    100: "NOT_AVAILABLE",
    101: "ALREADY_CONNECTED",
    102: "NOT_CONNECTED",
    103: "REQUEST_REJECTED",
    104: "UNEXPECTED_DISCONNECTION",
    105: "TIMEOUT",
    106: "NOT_SUPPORTED",
    200: "UNEXPECTED",
  ]

  private static let recoverableCodes: Set<String> = [
    "ALREADY_CONNECTED", "REQUEST_REJECTED", "UNEXPECTED_DISCONNECTION", "TIMEOUT",
    "NOW_CONNECTING", "READ_WRITE_ERROR", "ALREADY_EXECUTING", "BLUETOOTH_OFF",
  ]

  /// Safety nets in case the SDK never calls back.
  private static let connectTimeout: TimeInterval = 20
  private static let disconnectTimeout: TimeInterval = 5
  private static let scanRetryInterval: TimeInterval = 0.5

  private typealias PendingConnect = (
    id: String, token: UUID, resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock
  )

  // MARK: - State (main queue only)

  private var hasListeners = false
  private var central: CBCentralManager?
  private var lastEmittedBluetoothState = "unknown"

  /// Scales seen by discovery in this session (the SDK can only connect to these).
  private var discovered: [String: STARScale] = [:]
  /// Connected scales. STARScale.delegate is weak, so the module must hold the scale strongly.
  private var connected: [String: STARScale] = [:]

  // Discovery
  private var discoveryResolve: RCTPromiseResolveBlock?
  private var discoveryReject: RCTPromiseRejectBlock?
  private var discoveryFound: [[String: Any]] = []
  private var discoveryTimer: DispatchWorkItem?

  // Connect: at most one at a time (the SDK has one manager delegate for all scales).
  private var pendingConnect: PendingConnect?
  /// The pending connect is waiting for its scale to show up in a scan (see header note).
  private var connectNeedsScan = false
  /// The SDK was asked to connect the pending scale (waiting for didConnect).
  private var connectRequested = false
  private var connectTimer: DispatchWorkItem?

  private var scanRetry: DispatchWorkItem?
  private var pendingDisconnects: [String: [RCTPromiseResolveBlock]] = [:]
  private var disconnectTokens: [String: UUID] = [:]
  private var pendingZero: [String: (resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock)] = [:]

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
    // Async: never block on main from the module queue.
    if Thread.isMainThread {
      tearDown()
    } else {
      DispatchQueue.main.async { self.tearDown() }
    }
    super.invalidate()
  }

  // MARK: - Exported methods

  @objc(startDiscovery:resolver:rejecter:)
  func startDiscovery(_ timeoutMs: NSNumber,
                      resolver resolve: @escaping RCTPromiseResolveBlock,
                      rejecter reject: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      self.prepareSdk()
      self.finishDiscovery() // A new search supersedes a running one.
      if let failure = self.bluetoothFailure(self.ensureCentral().state) {
        return self.reject(reject, failure.code, failure.message, operation: "discover")
      }
      self.discoveryResolve = resolve
      self.discoveryReject = reject
      self.discoveryFound = []
      let timer = DispatchWorkItem { [weak self] in self?.finishDiscovery() }
      self.discoveryTimer = timer
      DispatchQueue.main.asyncAfter(deadline: .now() + timeoutMs.doubleValue / 1000, execute: timer)
      self.updateScanning()
    }
  }

  @objc(stopDiscovery:rejecter:)
  func stopDiscovery(_ resolve: @escaping RCTPromiseResolveBlock,
                     rejecter reject: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      self.finishDiscovery()
      resolve(nil)
    }
  }

  @objc(connect:interfaceType:resolver:rejecter:)
  func connect(_ identifier: String,
               interfaceType: String,
               resolver resolve: @escaping RCTPromiseResolveBlock,
               rejecter reject: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      guard interfaceType == "bluetoothLE" else {
        return self.reject(reject, "NOT_SUPPORTED", "iOS scales connect over BLE only",
                           operation: "connect", id: identifier)
      }
      if self.connected[identifier] != nil {
        return self.reject(reject, "ALREADY_CONNECTED", "Scale already connected",
                           operation: "connect", id: identifier)
      }
      if self.pendingConnect != nil {
        return self.reject(reject, "NOW_CONNECTING", "Another scale is connecting",
                           operation: "connect", id: identifier)
      }
      self.prepareSdk()
      if let failure = self.bluetoothFailure(self.ensureCentral().state) {
        return self.reject(reject, failure.code, failure.message, operation: "connect", id: identifier)
      }
      self.finishDiscovery()

      let token = UUID()
      self.pendingConnect = (identifier, token, resolve, reject)
      self.connectRequested = false
      let timer = DispatchWorkItem { [weak self] in
        guard let self = self, let pending = self.pendingConnect, pending.token == token else { return }
        self.abandonPendingConnect()
        self.reject(pending.reject, "TIMEOUT", "Scale did not respond", operation: "connect", id: identifier)
      }
      self.connectTimer = timer
      DispatchQueue.main.asyncAfter(deadline: .now() + Self.connectTimeout, execute: timer)

      if let scale = self.discovered[identifier], self.ensureCentral().state == .poweredOn {
        self.requestConnect(scale)
      } else {
        // Not scanned in this session (e.g. paired before an app restart), or Bluetooth still
        // starting: scan for it and connect when it is discovered.
        self.connectNeedsScan = true
        self.updateScanning()
      }
    }
  }

  @objc(disconnect:resolver:rejecter:)
  func disconnect(_ identifier: String,
                  resolver resolve: @escaping RCTPromiseResolveBlock,
                  rejecter reject: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      if let pending = self.pendingConnect, pending.id == identifier {
        // Closing the screen while connecting: cancel the SDK connection too.
        self.abandonPendingConnect()
        self.reject(pending.reject, "NOT_CONNECTED", "Connection cancelled", operation: "connect", id: identifier)
      }
      guard let scale = self.connected[identifier] else {
        return resolve(nil)
      }
      let alreadyDisconnecting = self.pendingDisconnects[identifier] != nil
      self.pendingDisconnects[identifier, default: []].append(resolve)
      if alreadyDisconnecting { return }

      let token = UUID()
      self.disconnectTokens[identifier] = token
      STARDeviceManager.shared().disconnectScale(scale)
      DispatchQueue.main.asyncAfter(deadline: .now() + Self.disconnectTimeout) { [weak self] in
        guard let self = self, self.disconnectTokens[identifier] == token else { return }
        // The SDK didn't confirm; forget the scale anyway so the screen can close cleanly.
        self.releaseScale(identifier)
        self.settleDisconnects(identifier)
      }
    }
  }

  @objc(zero:resolver:rejecter:)
  func zero(_ identifier: String,
            resolver resolve: @escaping RCTPromiseResolveBlock,
            rejecter reject: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      guard let scale = self.connected[identifier] else {
        return self.reject(reject, "NOT_CONNECTED", "Scale not connected", operation: "zero", id: identifier)
      }
      if self.pendingZero[identifier] != nil {
        return self.reject(reject, "ALREADY_EXECUTING", "Zero already in progress", operation: "zero", id: identifier)
      }
      self.pendingZero[identifier] = (resolve, reject)
      scale.update(STARScaleSetting.zeroPointAdjustment)
    }
  }

  @objc(getBluetoothState:rejecter:)
  func getBluetoothState(_ resolve: @escaping RCTPromiseResolveBlock,
                         rejecter reject: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      resolve(Self.describe(self.ensureCentral().state))
    }
  }

  @objc(getSdkVersion:rejecter:)
  func getSdkVersion(_ resolve: @escaping RCTPromiseResolveBlock,
                     rejecter reject: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      resolve(STARDeviceManager.shared().versionString)
    }
  }

  // MARK: - SDK / Bluetooth helpers

  /// Creates the SDK singleton (and with it the SDK's own CBCentralManager) and installs the delegate.
  private func prepareSdk() {
    let manager = STARDeviceManager.shared()
    manager.delegate = self // Singleton with one (weak) delegate.
  }

  /// CoreBluetooth manager used only to learn the Bluetooth state (the SDK doesn't report it).
  /// Created lazily so the Bluetooth permission prompt appears on first scale use, not at launch.
  @discardableResult
  private func ensureCentral() -> CBCentralManager {
    if let central = central { return central }
    _ = STARDeviceManager.shared() // Start the SDK's central first so it powers on alongside ours.
    let created = CBCentralManager(delegate: self, queue: .main,
                                   options: [CBCentralManagerOptionShowPowerAlertKey: false])
    central = created
    return created
  }

  /// A hard Bluetooth failure for `state`, or `nil` when usable / still starting (`.unknown`, `.resetting`).
  private func bluetoothFailure(_ state: CBManagerState) -> (code: String, message: String)? {
    switch state {
    case .poweredOff: return ("BLUETOOTH_OFF", "Bluetooth is powered off")
    case .unauthorized: return ("PERMISSION_DENIED", "Bluetooth access denied")
    case .unsupported: return ("NOT_AVAILABLE", "Bluetooth LE unsupported")
    default: return nil
    }
  }

  private var scanWanted: Bool {
    discoveryResolve != nil || (pendingConnect != nil && connectNeedsScan)
  }

  /// Starts/stops the SDK scan to match what is wanted, re-issuing `scanForScales` until it takes.
  private func updateScanning() {
    scanRetry?.cancel()
    scanRetry = nil
    guard scanWanted else {
      STARDeviceManager.shared().stopScan()
      return
    }
    if ensureCentral().state == .poweredOn {
      STARDeviceManager.shared().scanForScales() // No-op while the SDK is already scanning.
    }
    let retry = DispatchWorkItem { [weak self] in self?.updateScanning() }
    scanRetry = retry
    DispatchQueue.main.asyncAfter(deadline: .now() + Self.scanRetryInterval, execute: retry)
  }

  private func requestConnect(_ scale: STARScale) {
    connectNeedsScan = false
    connectRequested = true
    updateScanning() // Stops scanning unless a discovery is running.
    STARDeviceManager.shared().connect(scale)
  }

  private func clearPendingConnect() {
    connectTimer?.cancel()
    connectTimer = nil
    pendingConnect = nil
    connectNeedsScan = false
    connectRequested = false
    updateScanning()
  }

  /// Clears the pending connect AND cancels the SDK's in-flight connection, if one was requested.
  /// (Otherwise the SDK keeps connecting and the next attempt fails with 101 "already connected".)
  private func abandonPendingConnect() {
    guard let pending = pendingConnect else { return }
    let requested = connectRequested
    clearPendingConnect()
    if requested, let scale = discovered[pending.id] {
      STARDeviceManager.shared().disconnectScale(scale) // cancelPeripheralConnection in the SDK.
    }
  }

  private func finishDiscovery() {
    discoveryTimer?.cancel()
    discoveryTimer = nil
    let resolve = discoveryResolve
    discoveryResolve = nil
    discoveryReject = nil
    updateScanning()
    resolve?(discoveryFound)
    discoveryFound = []
  }

  private func releaseScale(_ identifier: String) {
    if let scale = connected.removeValue(forKey: identifier) {
      scale.delegate = nil
    }
    if let zero = pendingZero.removeValue(forKey: identifier) {
      reject(zero.reject, "NOT_CONNECTED", "Scale disconnected", operation: "zero", id: identifier)
    }
  }

  private func settleDisconnects(_ identifier: String) {
    disconnectTokens.removeValue(forKey: identifier)
    pendingDisconnects.removeValue(forKey: identifier)?.forEach { $0(nil) }
  }

  private func tearDown() {
    if let reject = discoveryReject {
      discoveryResolve = nil
      reject("NOT_AVAILABLE", "Module invalidated", nil)
    }
    finishDiscovery()
    if let pending = pendingConnect {
      abandonPendingConnect()
      reject(pending.reject, "NOT_CONNECTED", "Module invalidated", operation: "connect", id: pending.id)
    }
    for (identifier, scale) in connected {
      STARDeviceManager.shared().disconnectScale(scale)
      releaseScale(identifier)
      settleDisconnects(identifier)
    }
    scanRetry?.cancel()
    scanRetry = nil
    STARDeviceManager.shared().stopScan()
    if STARDeviceManager.shared().delegate === self {
      STARDeviceManager.shared().delegate = nil
    }
    central?.delegate = nil
    central = nil
  }

  // MARK: - Emitting / errors

  private func emit(_ name: String, _ body: [String: Any]) {
    guard hasListeners else { return }
    sendEvent(withName: name, body: body)
  }

  private func errorBody(code: String, message: String, operation: String,
                         id: String? = nil, nativeCode: Int? = nil) -> [String: Any] {
    var body: [String: Any] = [
      "code": code,
      "message": message,
      "recoverable": Self.recoverableCodes.contains(code),
      "operation": operation,
    ]
    if let id = id { body["id"] = id }
    if let nativeCode = nativeCode { body["nativeCode"] = nativeCode }
    return body
  }

  private func errorBody(from error: Error, operation: String, id: String?) -> [String: Any] {
    let nsError = error as NSError
    let code = nsError.domain == Self.sdkErrorDomain
      ? (Self.errorCodes[nsError.code] ?? "UNEXPECTED")
      : "UNEXPECTED"
    return errorBody(code: code, message: nsError.localizedDescription, operation: operation,
                     id: id, nativeCode: nsError.domain == Self.sdkErrorDomain ? nsError.code : nil)
  }

  private func reject(_ reject: RCTPromiseRejectBlock, _ code: String, _ message: String,
                      operation: String, id: String? = nil, nativeCode: Int? = nil) {
    let body = errorBody(code: code, message: message, operation: operation, id: id, nativeCode: nativeCode)
    reject(code, message, NSError(domain: "StarMgsIOModule", code: nativeCode ?? 0, userInfo: body))
  }

  private func reject(_ reject: RCTPromiseRejectBlock, error: Error, operation: String, id: String?) {
    let body = errorBody(from: error, operation: operation, id: id)
    let code = body["code"] as? String ?? "UNEXPECTED"
    let message = body["message"] as? String ?? ""
    reject(code, message, NSError(domain: "StarMgsIOModule", code: (error as NSError).code, userInfo: body))
  }

  private static func describe(_ state: CBManagerState) -> String {
    switch state {
    case .poweredOn: return "poweredOn"
    case .poweredOff: return "poweredOff"
    case .unauthorized: return "unauthorized"
    case .unsupported: return "unsupported"
    default: return "unknown"
    }
  }

  // MARK: - Enum normalisation (Android SDK names on both platforms)

  private static func name(of unit: STARUnit) -> String {
    switch unit {
    case .MG: return "MG"
    case .G: return "G"
    case .KG: return "KG"
    case .CT: return "CT"
    case .MOM: return "MOM"
    case .OZ: return "OZ"
    case .LB: return "LB"
    case .OZT: return "OZT"
    case .DWT: return "DWT"
    case .GN: return "GN"
    case .TLH: return "TLH"
    case .TLS: return "TLS"
    case .TLT: return "TLT"
    case .TO: return "TO"
    case .MSG: return "MSG"
    case .BAT: return "BAT"
    case .PCS: return "PCS"
    case .percent: return "PERCENT"
    case .coefficient: return "COEFFICIENT"
    default: return "INVALID"
    }
  }

  private static func name(of status: STARStatus) -> String {
    switch status {
    case .stable: return "STABLE"
    case .unstable: return "UNSTABLE"
    case .error: return "ERROR"
    default: return "INVALID"
    }
  }

  private static func name(of dataType: STARDataType) -> String {
    switch dataType {
    case .netNotTared: return "NET_NOT_TARED"
    case .net: return "NET"
    case .tare: return "TARE"
    case .presetTare: return "PRESET_TARE"
    case .total: return "TOTAL"
    case .unit: return "UNIT"
    case .gross: return "GROSS"
    default: return "INVALID"
    }
  }

  /// `nil` for MG-T scales (the SDK reports `invalid`).
  private static func name(of comparator: STARComparatorResult) -> String? {
    switch comparator {
    case .shortage: return "SHORTAGE"
    case .proper: return "OK"
    case .over: return "OVER"
    default: return nil
    }
  }

  private static func name(of type: STARScaleType_ENUM) -> String {
    switch type {
    case .MGS: return "MGS"
    case .MGTS: return "MGTS"
    default: return "UNKNOWN"
    }
  }
}


// MARK: - CBCentralManagerDelegate

extension ScaleModule: CBCentralManagerDelegate {
  // Delivered on .main (the queue passed to CBCentralManager).
  func centralManagerDidUpdateState(_ central: CBCentralManager) {
    if let failure = bluetoothFailure(central.state) {
      // Bluetooth went off / was denied: fail what is waiting instead of hanging.
      if let reject = discoveryReject, discoveryFound.isEmpty {
        discoveryResolve = nil
        self.reject(reject, failure.code, failure.message, operation: "discover")
      }
      finishDiscovery()
      if let pending = pendingConnect {
        abandonPendingConnect()
        self.reject(pending.reject, failure.code, failure.message, operation: "connect", id: pending.id)
      }
    } else if central.state == .poweredOn {
      if let pending = pendingConnect, !connectRequested, let scale = discovered[pending.id] {
        requestConnect(scale)
      }
      updateScanning()
    }

    let state = Self.describe(central.state)
    if state != lastEmittedBluetoothState {
      lastEmittedBluetoothState = state
      emit(Event.bluetoothStateChange, ["state": state])
    }
  }
}

// MARK: - STARDeviceManagerDelegate

extension ScaleModule: STARDeviceManagerDelegate {
  func manager(_ manager: STARDeviceManager, didDiscover scale: STARScale?, error: Error?) {
    DispatchQueue.main.async {
      if let error = error {
        self.emit(Event.error, self.errorBody(from: error, operation: "discover", id: nil))
        return
      }
      guard let scale = scale, let identifier = scale.identifier else { return }
      self.discovered[identifier] = scale

      if let pending = self.pendingConnect, pending.id == identifier, self.connectNeedsScan {
        self.requestConnect(scale)
      }

      guard self.discoveryResolve != nil,
            !self.discoveryFound.contains(where: { ($0["id"] as? String) == identifier }) else { return }
      let body: [String: Any] = [
        "id": identifier,
        "name": scale.name ?? identifier,
        "interface": "bluetoothLE",
        "scaleType": Self.name(of: scale.scaleType),
      ]
      self.discoveryFound.append(body)
      self.emit(Event.discoverScale, body)
    }
  }

  func manager(_ manager: STARDeviceManager, didConnect scale: STARScale?, error: Error?) {
    DispatchQueue.main.async {
      let identifier = scale?.identifier
      guard let pending = self.pendingConnect, self.connectRequested,
            identifier == nil || pending.id == identifier else {
        // Nobody is waiting (cancelled / timed out): release the scale so it stays free.
        if error == nil, let scale = scale { STARDeviceManager.shared().disconnectScale(scale) }
        return
      }
      if let error = error as NSError?, error.domain == Self.sdkErrorDomain {
        if error.code == 100 {
          // The SDK's own central wasn't powered on yet (e.g. right after a Bluetooth off/on):
          // retry through a scan; the connect timer still bounds the attempt.
          self.connectRequested = false
          self.connectNeedsScan = true
          self.updateScanning()
          return
        }
        if error.code == 101, self.connected[pending.id] == nil {
          // An earlier attempt is still connecting in the SDK; nothing is held here.
          self.clearPendingConnect()
          self.reject(pending.reject, "NOW_CONNECTING", "Scale is still connecting",
                      operation: "connect", id: pending.id, nativeCode: 101)
          return
        }
      }
      self.clearPendingConnect()

      if let error = error {
        self.reject(pending.reject, error: error, operation: "connect", id: pending.id)
        return
      }
      guard let scale = scale else {
        self.reject(pending.reject, "UNEXPECTED", "No scale returned", operation: "connect", id: pending.id)
        return
      }
      scale.delegate = self
      self.connected[pending.id] = scale
      pending.resolve(nil)
      self.emit(Event.connectScale, ["id": pending.id])
    }
  }

  func manager(_ manager: STARDeviceManager, didDisconnectScale scale: STARScale?, error: Error?) {
    DispatchQueue.main.async {
      guard let identifier = scale?.identifier else { return }
      // Ignore callbacks for a scale object we no longer hold (e.g. an older connection).
      if let held = self.connected[identifier], let scale = scale, held !== scale { return }
      let wasConnected = self.connected[identifier] != nil
      let requested = self.pendingDisconnects[identifier] != nil
      self.releaseScale(identifier)
      self.settleDisconnects(identifier)
      guard wasConnected || requested else { return }

      var body: [String: Any] = ["id": identifier]
      if let error = error {
        let nsError = error as NSError
        body["reason"] = nsError.domain == Self.sdkErrorDomain && nsError.code == 104 ? "lost" : "error"
        body["error"] = self.errorBody(from: error, operation: "disconnect", id: identifier)
      } else {
        body["reason"] = requested ? "requested" : "lost"
      }
      self.emit(Event.disconnectScale, body)
    }
  }
}

// MARK: - STARScaleDelegate

extension ScaleModule: STARScaleDelegate {
  func scale(_ scale: STARScale!, didRead scaleData: STARScaleData!, error: Error!) {
    DispatchQueue.main.async {
      guard let identifier = scale?.identifier, let held = self.connected[identifier], held === scale else {
        return
      }
      if let error = error {
        self.emit(Event.error, self.errorBody(from: error, operation: "read", id: identifier))
        return
      }
      guard let data = scaleData else { return }
      let status = Self.name(of: data.status)
      var body: [String: Any] = [
        "id": identifier,
        "value": data.weight,
        "decimals": data.numberOfDecimalPlaces,
        "unit": Self.name(of: data.unit),
        "status": status,
        "isStable": status == "STABLE",
        "dataType": Self.name(of: data.dataType),
        "raw": data.rawString ?? "",
        "timestamp": Date().timeIntervalSince1970 * 1000,
      ]
      if let comparator = Self.name(of: data.comparatorResult) {
        body["comparator"] = comparator
      } else {
        body["comparator"] = NSNull() // MG-T scales have no comparator.
      }
      self.emit(Event.readScaleData, body)
    }
  }

  func scale(_ scale: STARScale!, didUpdate setting: STARScaleSetting, error: Error!) {
    DispatchQueue.main.async {
      let identifier = scale?.identifier ?? ""
      let pending = self.pendingZero.removeValue(forKey: identifier)
      var body: [String: Any] = ["id": identifier, "setting": "ZERO_POINT_ADJUSTMENT"]
      if let error = error {
        body["error"] = self.errorBody(from: error, operation: "zero", id: identifier)
        if let pending = pending { self.reject(pending.reject, error: error, operation: "zero", id: identifier) }
      } else {
        pending?.resolve(nil)
      }
      self.emit(Event.updateSetting, body)
    }
  }
}
