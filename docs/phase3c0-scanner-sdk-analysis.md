# Phase 3C-0 — StarSCAN dual SDK analysis (barcode scanners)

- **Status:** Draft for approval. No code written yet.
- **Date:** 2026-09-24
- **Sources read:**
  - iOS: `star-micronics/starlabs-starscan-sdk-ios` — README, the `StarSCAN.framework` public Swift interface
    (`arm64-apple-ios.swiftinterface`, 1,044 lines) and ObjC headers, framework `Info.plist`, and the demo app
    (`AppDelegate`, `Central`, `NewConnect`, `PeripheralDelegate`, `PeripheralCell`, `ViewController`, `Info.plist`).
    The bundled SnapKit / Lottie / SwiftyBeaver sources are demo-only UI/logging dependencies.
  - Android: uploaded `starscan-android-sdk.zip` (StarSCANForAndroid **V1.0.2**, SDK reports **V1.0.3**) — all
    `smsdk` sources (`SMDevice`, `SMDeviceStream`, `SMCommStream`, `SMUSBStream`, `SMUsbPos`, `SMUsbComposite`,
    `SMUsbCdc`, `SMUartStream`, `SMError`), `serial-port` module, the demo `MainActivity`, manifests, Gradle files,
    `ifree-change.patch` (a device-vendor patch for an integrated scanner — not relevant to us) and the PDF
    "Instructions for StarSCAN".

| | iOS | Android |
|---|---|---|
| SDK version | StarSCAN.framework **1.0.1** (build 3, Xcode 15, iOS 12+) | smsdk **V1.0.3** (source, compileSdk 33, minSdk 17) |
| Transport | **BLE only** (scanner must be in BLE mode) | **USB** (CDC / HID-POS / Composite KBW+POS) and UART (root only — not used) |
| Supported models (stated) | BSH-20B, BSH-32B | Not stated; matches any Star USB device (VID `0x0519`) whose PID low byte is a scanner interface class |
| Distribution | **Static** framework, **arm64 device slice only** (no simulator slice) | Source modules (`smsdk` + `serial-port` with prebuilt `libserial_port.so`) |

Catalog impact: iOS can drive **BSH-32B** (BSH-20B isn't in the catalog). Android USB should cover **BSH-20U, BSH-32U,
BSD-40U** and possibly the other USB models — to be confirmed on hardware (see Q5).

## 1. Side-by-side comparison

| Feature | iOS (BLE / Swift) | Android (USB / Java) | Unified interface |
|---|---|---|---|
| **Discovery / detection** | **No device list.** `StarSCANCentral.instance.startScanAndConnect()` scans continuously while the app shows a **pairing barcode** (`generateConnectCodeBitmap()` Data Matrix 176×176, or `generateConnectBarCode128()`); the scanner scans it and the SDK connects. `onStartConnecting(cbPeripheral, reconnect)` → `onPeripheralReady(StarSCANPeripheral)`. Alternative: `useSystemConnectedPeripheral(name?, uuid?)` for a scanner already connected in iOS Settings. Scanning never stops by itself (`stopScan()`). | **No discovery API.** `sm_OpenDevice(context, listener)` enumerates `UsbManager.getDeviceList()` and opens the **first** device with VID `0x0519` and a matching PID class for the chosen `DevClass` (CDC / POS / COMPOSITE). Plug events come from the SDK's own receiver (`actionUsbPlug(1/0)`). | `startDiscovery()`: iOS = start pairing mode and return the pairing image (base64 PNG) so the screen can show it; Android = enumerate attached Star USB scanners. Both emit **`ScannerDeviceFound {id, name, connectionType}`** (iOS on `onStartConnecting`, Android per USB device). |
| **Connection API** | Implicit — scanning the pairing code connects. Ready = `onPeripheralReady`; data needs `peripheral.peripheralDelegate = self`. Multiple scanners supported. | `new SMDevice(DevClass)` + `sm_OpenDevice(context, listener)` → `true` when opened. Needs USB permission **first**; otherwise the SDK calls `requestPermission` itself and returns `false`. One device per `SMDevice`. | `connect(device)` → Promise. iOS: resolves on `onPeripheralReady` (or immediately if already ready). Android: native module requests USB permission, then opens with the right `DevClass` (tries COMPOSITE → POS → CDC based on the PID class). |
| **Scan data event** | `StarSCANPeripheralDelegate.onScanDataReceived(peripheral, Data)` — raw bytes, **main thread**; the demo decodes UTF-8. | `SMUsbListener.actionUsbRecv(byte[] buf, int len)` on a **Timer thread**. The SDK reassembles 64-byte HID-POS packets (50 ms quiet time) / CDC chunks (20 ms). `buf` is an **internal buffer the SDK reuses** — it must be copied immediately. The demo decodes default charset / UTF-8 / GB18030. | **`ScannerBarcodeReceived {data, symbology, timestamp}`**. Both natives decode UTF-8 (fallback ISO-8859-1), strip trailing CR/LF/NUL suffixes, and send one event per scan. |
| **Barcode format / symbology** | **None** — payload only. | **None** — payload only. (`sm_SendCommand` can change scanner settings, e.g. enable a code-ID prefix.) | `symbology: "UNKNOWN"` on both by default (Q3 offers an AIM-ID option). |
| **Connection state events** | `centralManagerDidUpdateState(CBCentralManager)`, `onStartConnecting(_, reconnect)`, `onStopConnecting`, `onPeripheralReady`, `onPeripheralDidDisconnect` (central delegate) and `onReady` / `onDidDisconnect` (peripheral delegate). | `actionUsbPlug(1)` / `actionUsbPlug(0)` (attach / detach of the opened device only), `sm_DeviceIsOpen()`, `sm_GetDevStatus()`. | **`ScannerConnectionChange {status}`** with `DISCONNECTED \| SCANNING \| CONNECTING \| CONNECTED \| ERROR`, identical on both. |
| **Disconnect handling** | The SDK **reconnects automatically** (`onStartConnecting(_, reconnect: true)`; `getReconnectPeripherals()`). `clearConnect(peripheral, showAlert)` forgets a scanner (pass `showAlert: false`); `clearDisconnectedPeripherals()`. | Unplug → `actionUsbPlug(0)`; the app must `sm_CloseDevice()` and reopen on the next attach. **Re-plugging needs USB permission again** unless the app is system-signed or the device matches a manifest device filter the user allowed with "always". | `disconnect()` → iOS `clearConnect(showAlert:false)`; Android close + stop auto-open. Unexpected loss → `CONNECTING` while iOS auto-reconnects / Android waits for re-attach, then `CONNECTED`. |
| **Permission requirements** | `NSBluetoothAlwaysUsageDescription` (already present). The demo also declares `UIBackgroundModes: bluetooth-central`, and the SDK uses CoreBluetooth **state restoration** — not needed if we pause in the background (Q4). | **No runtime permission** — per-device USB permission dialog (`UsbManager.requestPermission`); `android.hardware.usb.host` (already declared, `required=false`); a USB device filter for the scanners. The demo's storage permissions are only for firmware/config files — not needed. | iOS: Bluetooth authorisation via the native module's `CBCentralManager` state (`unauthorized` → explanation screen with Open Settings). Android: `ScannerError {code:'USB_PERMISSION_DENIED'}` → recovery action "Unplug and replug, then tap Allow". |

## 2. Discrepancies

**Detection flows are fundamentally different**

- iOS pairs by **scanning a barcode shown on the iPad**. There is no list of nearby scanners to pick from.
- Android has no discovery at all: the SDK opens the **first** Star USB device it finds.
- iOS needs Bluetooth authorisation and a scan lifecycle; the SDK keeps scanning (and draining battery) until
  `stopScan()`.
- Android needs a USB permission per device, and again after every re-plug. The SDK's own permission request uses a
  **mutable PendingIntent with an implicit Intent, which crashes on Android 14+ with targetSdk 34+** (the app targets 36).
  So the native module must request permission itself, with an explicit, package-scoped intent, before calling
  `sm_OpenDevice`.

**Scan data**

- iOS delivers `Data` on the main thread.
- Android delivers `(byte[], len)` on a timer thread, from a reused buffer.
- Neither SDK reports a symbology.
- Either may carry a CR/LF suffix, depending on scanner settings.

**Reconnect**

- The iOS SDK reconnects BLE scanners by itself.
- Android re-enumerates on every plug, and the SDK's plug listener only fires for the device it opened.

**Multiplicity:** iOS can hold several scanners at once; Android `SMDevice` opens one.

**SDK quirks we must work around**

- **iOS:**
  - The framework is **device-only (arm64, static)**, so simulator builds would fail to link.
  - It can show its **own `UIAlertController`s** (e.g. `clearConnect` with `showAlert`, "multi-device" alerts).
  - It expects `StarSCANCentral.instance.application(_:didFinishLaunchingWithOptions:)` at start-up.
- **Android:**
  - The PendingIntent crash (above).
  - The SDK's broadcast receiver is registered before the permission check, so it **leaks** when permission is missing.
  - The `DEV_UART` constructor case falls through to an error log (harmless).
  - The `serial-port` module ships `.so` files for obsolete ABIs (mips, armeabi) — excluded when packaging.

**Scale-module parity notes**

- The brief lists `onCatalystInstanceDestroy()`, but it no longer exists in RN 0.87, so cleanup goes in `invalidate()`
  (plus `onHostDestroy()` for the receiver), as for scales.
- "ScaleError shape" is read as the same `{ code, message, recoverable }` shape, named `ScannerError`.

## 3. Normalisation

| # | Discrepancy | How the unified interface handles it |
|---|---|---|
| 1 | Barcode pairing (iOS) vs USB enumeration (Android) | `startDiscovery()` means "make scanners available". iOS starts `startScanAndConnect()` and returns `{ pairingImage: base64 PNG }` for the pairing screen (with a Data Matrix ↔ Code 128 toggle). Android enumerates `UsbManager` for VID `0x0519` scanner-class PIDs. Both emit `ScannerDeviceFound`, and both resolve with the `ScannerDevice[]` found in the window. |
| 2 | iOS never stops scanning | The native module calls `stopScan()` as soon as the target scanner is ready, when the pairing screen closes, on timeout (60 s), and when the app goes to the background. |
| 3 | Android permission crash / leak | The native module owns USB permission. On attach or `connect()`: if there's no permission, `requestPermission` with an **explicit** `PendingIntent` (`setPackage`, `FLAG_MUTABLE`) and a receiver for the result. Only then is `sm_OpenDevice` called, so the SDK's own request path is never reached. Denied → `ScannerError USB_PERMISSION_DENIED` (recoverable). |
| 4 | Attach / detach | The Android module registers `ACTION_USB_DEVICE_ATTACHED` / `DETACHED` itself (the SDK's listener only covers the opened device). Detach → close + `CONNECTING` (waiting for re-plug); re-attach of the paired device → permission → reopen → `CONNECTED`. The receiver is removed in `onHostDestroy()` and `invalidate()`. |
| 5 | Payload format | Native: copy bytes → decode UTF-8 (fallback ISO-8859-1) → strip trailing `\r \n \0` → one `ScannerBarcodeReceived`. Android copies the reused buffer before leaving the SDK thread. |
| 6 | No symbology | `symbology: "UNKNOWN"` on both. Optional (Q3): if a scan starts with an AIM identifier (`]` + code char + modifier, e.g. `]E0` = EAN-13, `]C0` = Code 128, `]Q1` = QR, `]d2` = DataMatrix), JS strips it and maps it to a name. It is enabled by scanning Star's "AIM ID on" setup barcode once, so it works the same way on both platforms. |
| 7 | Reconnect | iOS: the SDK reconnects; `onStartConnecting(reconnect:true)` → `CONNECTING`, `onPeripheralReady` → `CONNECTED`. Android: re-attach triggers auto-reopen. JS sees the same status sequence on both. |
| 8 | SDK UI alerts / start-up hook (iOS) | Always pass `showAlert: false`. Call `StarSCANCentral.instance.application(UIApplication.shared, didFinishLaunchingWithOptions: nil)` once from the module on the main thread (no AppDelegate edit). Any remaining SDK alert is noted for the hardware check. |
| 9 | Device-only iOS framework | Vendor it as a local pod linked **only for device builds** (`OTHER_LDFLAGS[sdk=iphoneos*]`). The Swift module compiles a stub under `#if targetEnvironment(simulator)` that reports `NOT_AVAILABLE`, and JS falls back to the mock scanner on the simulator. |
| 10 | Several scanners (iOS) vs one (Android) | v1 contract: one active scanner per app (matching the brief's `disconnect()` with no argument). iOS keeps the most recent ready scanner and ignores others (logged). |
| 11 | Errors | One `ScannerError {code, message, recoverable}` table on both: `BLUETOOTH_OFF`, `BLUETOOTH_UNAUTHORIZED`, `BLUETOOTH_UNSUPPORTED`, `USB_PERMISSION_DENIED`, `USB_DEVICE_NOT_FOUND`, `OPEN_FAILED`, `CONNECTION_LOST`, `PAIRING_TIMEOUT`, `NOT_AVAILABLE` (simulator / unsupported), `UNEXPECTED`. |

## 4. Permissions

**iOS (`ios/StarTradeShow/Info.plist`)**
- `NSBluetoothAlwaysUsageDescription` — present; update the text to "printers, scales and scanners".
- `NSBluetoothPeripheralUsageDescription` — present (legacy, harmless).
- `UIBackgroundModes: bluetooth-central` — originally not planned (Q4), but **required**: StarSCAN.framework creates
  its `CBCentralManager` with state restoration, and iOS throws on Connect without this mode (found on first device
  test). Added; the app still stops scanning in the background. Expect an App Store review question about it.

**Android (`AndroidManifest.xml`)**
- `<uses-feature android:name="android.hardware.usb.host" android:required="false" />` — already present.
- USB device filter: add `<usb-device vendor-id="1305" />` for StarSCAN (the SDK matches VID `0x0519` plus PID
  class, and exact PIDs aren't published). This also makes Android offer the app when a scanner is plugged in.
- No runtime permissions for USB. The demo's storage / `MANAGE_EXTERNAL_STORAGE` permissions are **not** needed.

## 5. Where it plugs into the app

- The Trade Show scanner rows currently show "Connectivity coming in v2". Scanner rows would work like scale rows:
  - **Connect** → pairing: iOS shows the pairing barcode; Android picks the plugged-in USB scanner.
  - The row holds the connection, with **Disconnect** (pairing kept) and a **Scanner Output** button enabled only while
    connected.
  - The same session lifetime and auto-reconnect as scales.
- Platform support per row:
  - iOS: BSH-32B only.
  - Android: the USB models.
  - Other rows keep an explanatory note.
- The brief's structure is kept:
  - `src/native/ScannerNativeModule.ts` and `ScannerMockModule.ts`.
  - `ios/ScannerModule/` (local pod, with the framework vendored in `ios/ScannerModule/Frameworks/`).
  - `android/.../scanner/ScannerModule.java` and `ScannerPackage.java`.
  - `src/services/scanners/` (`IScannerAdapter`, the iOS / Android / mock adapters, `ScannerService`).
  - `useScannerField`, `useScannerFocusRegistry`, `ScannerProvider` at the app root.
  - The `__DEV__` floating mock-scan button.
- The Android SDK is vendored as source Gradle modules (`android/starscan/smsdk`, `android/starscan/serial-port`).
  **Update (implementation review):** the SDK builds its implicit mutable PendingIntent on *every* open, not only when
  permission is missing, so the Android 14 crash can't be avoided from outside. Three minimal, marked `[SMA patch]`
  changes were made (explicit intent, open only the chosen device, stop a leaked timer thread on close).
