# Phase 3B-0 — StarMgsIO dual SDK analysis (scales)

- **Status:** Approved 2026-09-23 and implemented in app v2.0.0. Decisions: bridge style A (legacy interop modules);
  SDK-rooted event names; connect only while Scale Output is open (Swift app behaviour); output-condition settings
  deferred; iOS SDK vendored through a local podspec.
- **Date:** 2026-09-23
- **Sources read:** both GitHub repos (READMEs, sample apps `ScanViewController.swift`/`ScaleViewController.swift` and
  `ScanActivity.java`/`ScaleActivity.java`), the iOS public headers in `StarMgsIO.xcframework`, the public API of
  `starmgsio.aar` (dumped with `javap`), both online manuals (API reference, installation, release history), and the
  original Swift app's `ScaleViewController.swift` / `ScaleOutputViewController.swift`.

| | iOS | Android |
|---|---|---|
| SDK version | **1.5.3** (2024-11-22) | **1.5.1** (2024-10-31) |
| Distribution | `StarMgsIO.xcframework` (embedded dynamic framework, ObjC headers + module map; SPM `binaryTarget`) | Maven Central `com.starmicronics:starmgsio:1.5.1` (AAR), or local `starmgsio.aar` |
| Stated OS support | iOS 13.0 – 18.0 | Android 9 (API 28) – 15 (API 35); AAR `minSdk 23` |
| Models | MG-S322/1501/8200 (+USCA/CA), MG-T12/30/60 (+UDB) | same |
| Interfaces | **BLE only** (CoreBluetooth) | **BLE + USB** (USB: MG-S only, not MG-T) |

All four catalog scales (MG-S322, MG-S1501, MG-S8200, MG-T30) are supported by both SDKs.

## 1. Side-by-side comparison

| Feature | iOS (Swift) SDK | Android (Java) SDK | Unified interface |
|---|---|---|---|
| **Discovery method** | `STARDeviceManager.shared().scanForScales()` (singleton). Results arrive through `STARDeviceManagerDelegate.manager(_:didDiscover:error:)` as live `STARScale` objects (`name`, `identifier` = CoreBluetooth peripheral UUID, `scaleType`). Runs until `stopScan()`. Scanning before Bluetooth is `poweredOn` silently does nothing, so the app needs its own `CBCentralManager` (both the sample and the Swift app do this). | `new StarDeviceManager(context, InterfaceType.All/BluetoothLowEnergy/USB).scanForScales(callback)`. Results arrive through `StarDeviceManagerCallback.onDiscoverScale(ConnectionInfo)`, a plain data object (`interfaceType` BLE/USB, `identifier` = MAC for BLE or a USB id, `deviceName`, `macAddress`, `baudRate`, `scaleType`). Runs until `stopScan()`. | `discover({ timeoutMs })` → `onDiscoverScale` event per scale: `{ id, name, interface: 'bluetoothLE' \| 'usb', scaleType: 'MGS' \| 'MGTS' \| 'unknown' }`. Resolves after the timeout (default 10 s, same as printers) or `stopDiscovery()`. |
| **Connection API** | `manager.connectScale(scale)` or `connectScaleWithIdentifier(uuid)`. Result through the *manager* delegate `didConnect(scale, error)`. Then `scale.delegate = …` must be set to receive data. | `manager.createScale(ConnectionInfo.Builder().setBleInfo(id)` or `.setUsbInfo(id).setBaudRate(1200).build())`, then `scale.connect(ScaleCallback)`. Result through `ScaleCallback.onConnect(scale, int status)`. | `connect({ id, interface })` → Promise that resolves on success or rejects with `ScaleError`, plus an `onConnectScale` event. The native module keeps an `id → scale` map. |
| **Weight callback** | Push: `STARScaleDelegate.scale(_:didRead:error:)` with `STARScaleData`, plus an `error` argument. | Push: `ScaleCallback.onReadScaleData(scale, ScaleData)`, no error argument (errors appear as `Status.ERROR`). | Push: `onReadScaleData` event (payload in section 4). **Neither SDK polls**, so no timers are needed. |
| **Stability flag** | `STARStatus`: invalid / stable / unstable / error | `ScaleData.Status`: INVALID / STABLE / UNSTABLE / ERROR | `status: 'stable' \| 'unstable' \| 'error' \| 'invalid'` plus `isStable: boolean` |
| **Unit handling** | `STARUnit` NS_ENUM (numeric): invalid, MG, G, KG, CT, MOM, OZ, LB, OZT, DWT, GN, TLH, TLS, TLT, TO, MSG, BAT, PCS, **percent**, **coefficient** | `ScaleData.Unit` Java enum: same 20 values, spelled **PERCENT**, **COEFFICIENT** | SDK-style string key `unit: 'G' \| 'KG' \| 'LB' \| 'OZ' \| … \| 'PERCENT' \| 'COEFFICIENT' \| 'INVALID'`. A JS map turns the key into a display label (`g`, `kg`, `lb`, `oz`, `%`, …; same table as both samples). |
| **Weight value** | `weight: double`, `numberOfDecimalPlaces: NSInteger`, `rawString` | `getWeight(): double`, `getNumberOfDecimalPlaces(): int`, `getRawString()` | `value: number`, `decimals: number`, `raw: string`. Formatted in JS as `value.toFixed(decimals)`, as the Android sample does. |
| **Data type (net/tare/gross)** | `STARDataType`: invalid, netNotTared, net, tare, presetTare, total, unit, gross | `ScaleData.DataType`: INVALID, NET_NOT_TARED, NET, TARE, PRESET_TARE, TOTAL, UNIT, GROSS | `dataType: 'NET_NOT_TARED' \| 'NET' \| 'TARE' \| 'PRESET_TARE' \| 'TOTAL' \| 'UNIT' \| 'GROSS' \| 'INVALID'` |
| **Comparator (MG-S only)** | `STARComparatorResult`: invalid, shortage, **proper**, over | `ComparatorResult`: INVALID, SHORTAGE, **OK**, OVER | `comparator: 'SHORTAGE' \| 'OK' \| 'OVER' \| null` (`null` for MG-T, as both samples hide it) |
| **Tare / Zero API** | Zero only: `scale.updateSetting(.zeroPointAdjustment)` → `didUpdateSetting(setting, error)`. **No tare API.** | Zero only: `scale.updateSetting(ScaleSetting.ZeroPointAdjustment)` → `onUpdateSetting(scale, setting, int status)`. **No tare API.** | `zero(id)` → Promise. **No `tare()`**: tare is done with the scale's own TARE key, and the result shows up as `dataType: 'NET'/'TARE'`. |
| **Output condition** | **Not available** | `scale.updateOutputConditionSetting(…)` → `onUpdateOutputConditionSetting(…)` (since 1.3.0). MG-S: 8 modes. MG-T: only `ContinuousOutputAtAllTimes` and `ContinuousOutputAtStableTimes`. | `setOutputCondition(id, mode)`. Android: supported, validated per scale type. iOS: rejects with `NOT_SUPPORTED` (recoverable `false`). Proposed as **out of scope for this phase** (section 5, Q4). |
| **Error events** | `NSError` in domain `jp.star-m.starmgsio`, `STARErrorCode`: 100 NotAvailable, 101 AlreadyConnected, 102 NotConnected, 103 RequestRejected, 104 UnexpectedDisconnection, 105 Timeout, 106 NotSupported, 200 Unexpected | `int` status codes: 0 success, 100 NOT_AVAILABLE, 101 ALREADY_CONNECTED, 102 NOT_CONNECTED, 103 REQUEST_REJECTED, 104 UNEXPECTED_DISCONNECTION, 105 TIMEOUT, 106 NOT_SUPPORTED, **107 NOT_GRANTED_PERMISSION, 108 NOW_CONNECTING, 109 READ_WRITE_ERROR, 110 ALREADY_EXECUTING**, 200 UNEXPECTED_ERROR | `onError` / Promise rejection `{ code, message, recoverable, nativeCode, operation }`. Codes 100–106 and 200 have the **same numbers on both SDKs**, so both map through one shared table (section 3). |
| **Disconnect handling** | `manager.disconnectScale(scale)` → manager delegate `didDisconnect(scale, error)`. `error == nil` means requested; `unexpectedDisconnectionError` means physical loss. | `scale.disconnect()` → `onDisconnect(scale, int status)`. `DISCONNECT_SUCCESS` means requested; `DISCONNECT_UNEXPECTED_DISCONNECTION` means physical loss (also TIMEOUT / READ_WRITE_ERROR). | `disconnect(id)` → Promise. `onDisconnectScale` event `{ id, reason: 'requested' \| 'lost' \| 'error', error? }`. |
| **Bluetooth power state** | Not reported by the SDK (needs `CBCentralManager`) | Not reported by the SDK | `onBluetoothStateChange` `{ state: 'poweredOn' \| 'poweredOff' \| 'unauthorized' \| 'unsupported' \| 'unknown' }`, produced by the native module on both platforms |
| **Permissions** | `NSBluetoothAlwaysUsageDescription` (**already in Info.plist** for printers) | Android 12+: BLUETOOTH_SCAN/CONNECT; ≤ 11: FINE_LOCATION (**already declared and requested** by `services/permissions.ts`). USB: `device_filter.xml` with vendor 1305, products 4100–4102, 4136–4141 (**to add**). | Reuse `ensurePrinterPermissions(['bluetoothLE'])`, renamed to `ensureDevicePermissions`. |
| **Callback thread** | Not documented. The sample hops to main for discovery and touches UI directly in `didRead`. | Not documented. The sample updates UI directly, so callbacks come on the main thread. | Irrelevant to JS: both emitters are thread-safe. The native module serialises its own state on one queue/handler. |

## 2. Discrepancies

**Different method names for the same action**

| Action | iOS | Android |
|---|---|---|
| Found a scale | `manager:didDiscoverScale:error:` | `onDiscoverScale` |
| Connected | `manager:didConnectScale:error:` (manager delegate) | `onConnect` (scale callback) |
| Disconnected | `manager:didDisconnectScale:error:` (manager delegate) | `onDisconnect` (scale callback) |
| Weight | `scale:didReadScaleData:error:` | `onReadScaleData` |
| Zero done | `scale:didUpdateSetting:error:` | `onUpdateSetting` |
| Connect call | `STARDeviceManager.connectScale(_:)` | `Scale.connect(ScaleCallback)` after `createScale(ConnectionInfo)` |

**Event-driven vs polling:** there is no mismatch. Both SDKs push weight data and connection results. No interval
wrappers are needed, and neither needs a simulated weight stream.

**Different data formats**

1. Enums: iOS uses numeric `NS_ENUM` values with lower-camel Swift names (`.percent`, `.proper`); Android uses Java enums
   in UPPER_SNAKE (`PERCENT`, `OK`).
2. Comparator: iOS says "proper", Android says "OK".
3. Errors: iOS passes an `NSError` (or `nil`); Android passes an `int` status (0 = success).
4. Discovery results: iOS returns a live `STARScale` object you connect *with*; Android returns a `ConnectionInfo` value you
   build a `Scale` *from*.
5. Identifiers: iOS uses a CoreBluetooth UUID (different on every iPad for the same scale); Android BLE uses the MAC
   address. Android USB uses an opaque USB id.

**Features on one platform only**

| Feature | iOS | Android |
|---|---|---|
| USB scales (MG-S) | ✗ | ✓ |
| Output condition setting | ✗ | ✓ |
| `connectScaleWithIdentifier` (connect without scanning) | ✓ | ✓ in effect (`ConnectionInfo.Builder().setBleInfo(mac)`) |
| Error codes 107–110 | ✗ | ✓ |
| Scan by interface type | ✗ (BLE only) | ✓ |
| `ANY_DEVICE_IDENTIFIER` (non-BLE: first scale found) | ✗ | ✓ |

**Structural differences**

- iOS has one delegate on a singleton manager for *all* scales. Android has one callback per `Scale`.
- iOS `STARScale.delegate` is **weak** and must be set after `didConnect`, so the module must hold a strong
  reference to each scale.
- **SDK version skew:** iOS is 1.5.3 and Android is 1.5.1, so their release histories differ.
- **Stated OS limits are narrower than the app's:**
  - iOS SDK says iOS 13–18; the app targets iOS 15.1+ and will run on iPadOS 26.
  - The Android SDK says Android 9–15; the app's `minSdk` is 26 (Android 8) and it targets 36.
  - On hardware we must confirm iPadOS 26 and Android 16, and hide scale features below Android 9.

## 3. How the unified interface removes each discrepancy

| # | Discrepancy | Normalisation (where) |
|---|---|---|
| 1 | Different callback names | Native modules emit **one event set named after the SDK callbacks' common root**, as you suggested, so SDK release notes map straight to our code: `StarMgsIO.onDiscoverScale`, `StarMgsIO.onConnectScale`, `StarMgsIO.onDisconnectScale`, `StarMgsIO.onReadScaleData`, `StarMgsIO.onUpdateSetting`, plus two we add: `StarMgsIO.onBluetoothStateChange` and `StarMgsIO.onError`. The payloads are identical on both platforms. Mapping to your example names: `ScaleWeightUpdate` → `onReadScaleData`, `ScaleConnectionChange` → `onConnectScale`/`onDisconnectScale`, `ScaleError` → `onError`, `ScaleDeviceFound` → `onDiscoverScale`. |
| 2 | Connect result on manager (iOS) vs scale callback (Android) | Native: `connect()` returns a Promise settled by whichever callback fires, **and** emits `onConnectScale`. JS never sees the difference. |
| 3 | Live object (iOS) vs value object (Android) from discovery | Native keeps `id → STARScale` (iOS) or `id → ConnectionInfo/Scale` (Android). JS only handles `{ id, name, interface, scaleType }`. |
| 4 | Enum spellings / numeric vs string | Native converts every enum to the **Android-style UPPER_SNAKE string** (`KG`, `NET_NOT_TARED`, `OK`, `PERCENT`) on both platforms. iOS `proper` → `OK`. JS has one union type per enum. |
| 5 | `NSError` vs `int` status | One shared table, keyed by the SDK's own number (codes 100–106 and 200 are identical on both): 100 `NOT_AVAILABLE`, 101 `ALREADY_CONNECTED`, 102 `NOT_CONNECTED`, 103 `REQUEST_REJECTED`, 104 `UNEXPECTED_DISCONNECTION`, 105 `TIMEOUT`, 106 `NOT_SUPPORTED`, 107 `PERMISSION_DENIED`, 108 `NOW_CONNECTING`, 109 `READ_WRITE_ERROR`, 110 `ALREADY_EXECUTING`, 200 `UNEXPECTED`, plus module-level `BLUETOOTH_OFF` and `UNKNOWN_SCALE`. `recoverable` = `true` for 101, 104, 105, 108, 109, 110 and `BLUETOOTH_OFF`; `false` otherwise. `message` comes from our `strings.ts`, not the SDK. |
| 6 | Weight error arg (iOS) vs `Status.ERROR` (Android) | iOS `didRead` with an `error` → emit `onError` (operation `read`) and **no** weight event. Status ERROR on either platform → weight event with `status: 'error'`, `isStable: false`. |
| 7 | Zero result: `NSError?` vs `int` | `zero(id)` Promise resolves or rejects with the shared error table. Also emits `onUpdateSetting { id, setting: 'ZERO_POINT_ADJUSTMENT', error? }`. |
| 8 | Disconnect reason | iOS `error == nil` → `requested`; iOS 104 or Android `UNEXPECTED_DISCONNECTION` → `lost`; anything else → `error`. |
| 9 | Bluetooth state not reported by either SDK | Native owns a `CBCentralManager` (iOS) / `BluetoothAdapter` receiver (Android) → `onBluetoothStateChange`. `discover()` rejects with `BLUETOOTH_OFF` instead of hanging. On iOS, a scan requested before power-on is started automatically when Bluetooth reaches `poweredOn`, as in the Swift app. |
| 10 | Scan never ends on its own | The native module stops scanning after `timeoutMs` and emits the final list, the same pattern as `PrinterService.discoverPrinters`. |
| 11 | USB only on Android (MG-S only) | `interface` field on results. The Android adapter scans `All`, builds USB connections with `setBaudRate(1200)` (the sample's value; to be confirmed on an MG-S), and adds the USB product IDs to `device_filter.xml`. iOS results are always `bluetoothLE`. |
| 12 | Output condition Android-only | `setOutputCondition` exists in the interface. The iOS native module rejects with `NOT_SUPPORTED`; Android validates MG-T's two allowed modes before calling the SDK. (Proposed out of scope, Q4.) |
| 13 | Weak `STARScale.delegate` (iOS) | Module retains the scale strongly and sets itself as the delegate right after `didConnect`. |
| 14 | Identifier not portable across iPads | Store `{ id, interface, name }` per device (like printers). A reconnect on another iPad needs a new search, same as BLE printers today. |
| 15 | Android < 9 not supported by the SDK | `ScaleAndroidAdapter` reports `isSupported() === false` below API 28. The Trade Show scale row keeps the "coming soon" note there. |
| 16 | Multiple scales: one delegate (iOS) vs callback per scale (Android) | Every event carries `id`. Native keeps a map, so several trade-show scale rows can be connected at once. |
| 17 | Lifecycle cleanup | iOS `invalidate()`: `stopScan`, disconnect every scale, clear delegates, release the central manager. Android `invalidate()` + `onHostDestroy()`: same. **Note:** `onCatalystInstanceDestroy()` no longer exists in RN 0.87 (only `invalidate()`), so I'll use `invalidate()` instead of what the brief lists. |

## 4. Proposed contract (identical on both platforms)

```ts
// events (NativeEventEmitter names)
'StarMgsIO.onDiscoverScale'       { id: string; name: string; interface: 'bluetoothLE' | 'usb'; scaleType: 'MGS' | 'MGTS' | 'UNKNOWN' }
'StarMgsIO.onConnectScale'        { id: string }
'StarMgsIO.onDisconnectScale'     { id: string; reason: 'requested' | 'lost' | 'error'; error?: ScaleError }
'StarMgsIO.onReadScaleData'       { id: string; value: number; decimals: number; unit: ScaleUnit; status: ScaleStatus;
                                    isStable: boolean; dataType: ScaleDataType; comparator: 'SHORTAGE' | 'OK' | 'OVER' | null;
                                    raw: string; timestamp: number }
'StarMgsIO.onUpdateSetting'       { id: string; setting: 'ZERO_POINT_ADJUSTMENT'; error?: ScaleError }
'StarMgsIO.onBluetoothStateChange'{ state: 'poweredOn' | 'poweredOff' | 'unauthorized' | 'unsupported' | 'unknown' }
'StarMgsIO.onError'               ScaleError   // { code, message, recoverable, nativeCode?: number, operation, id? }

// methods (all return Promises; never used for streaming)
startDiscovery(timeoutMs) · stopDiscovery() · connect(id, interface) · disconnect(id) · zero(id)
setOutputCondition(id, mode)   // Android only; iOS rejects NOT_SUPPORTED
getSdkVersion()                // iOS STARDeviceManager.versionString / Android StarDeviceManager.getVersionName()
```

The TypeScript layer follows your structure: `IScaleAdapter` → `ScaleIOSAdapter` / `ScaleAndroidAdapter` →
`ScaleService`. The rest of the app uses it only through a `useScale` hook, the same way `PrinterService` is used today.
`ScaleService` methods return `ScaleResult<T>` and never throw. `ScaleMockModule` produces a realistic weight stream for
the iOS simulator, Android emulators without BLE, and Jest.

## 5. Decisions needed before coding

1. **Bridge style (SDK ambiguity with two approaches).** RN 0.87 runs the New Architecture only. Legacy modules still work
   through the interop layer, which is enabled by default here on both platforms.
   - **A. As briefed:** `RCT_EXTERN_MODULE` + `RCTEventEmitter` (Swift) and `ReactContextBaseJavaModule` +
     `RCTDeviceEventEmitter` (Java). It is quick and familiar and matches your file list. It is untyped at the boundary and
     depends on the interop layer, which React Native plans to remove eventually.
   - **B. Turbo Native Module:** a codegen spec (`src/native/NativeStarMgsIO.ts`) with typed methods and events. Same file
     layout, plus a thin ObjC++ shim on iOS because Swift can't implement the C++ spec directly. It is type-checked end to
     end and future-proof, at the cost of more boilerplate.
   - *Recommendation:* **A** now, because it matches your brief and has fewer moving parts to debug on hardware. The JS
     contract in section 4 is the same either way, so moving to B later only touches `src/native/` and the native files.
2. **Event names:** SDK-rooted names (`StarMgsIO.onReadScaleData`, …) as proposed, or your example names
   (`ScaleWeightUpdate`, …)?
3. **Connection lifetime:**
   - **(a)** Connect when a scale row is connected, and show the live weight inline on the Trade Show row with a **Zero**
     button.
   - **(b)** Connect only while a "Scale Output" screen is open, as in the Swift app.
   - *Recommendation:* **(a)** plus an optional detail screen. BLE scales accept one host, so a held connection is fine
     for a demo iPad.
4. **Scope of this phase:** zero point, live weight, status, data type and comparator on BLE for both platforms, plus USB
   on Android. Output condition settings deferred (Android-only)?
5. **iOS SDK packaging:**
   - Vendor `StarMgsIO.xcframework` into `ios/Frameworks/` through a small local podspec (`vendored_frameworks`), which
     fits our CocoaPods setup; or
   - add it through Swift Package Manager in Xcode.
   - *Recommendation:* the podspec, because it survives `pod install`.

## 6. Hardware checks to plan for

- MG-S322 / MG-S1501 / MG-S8200 / MG-T30 over BLE on iPad (iPadOS 26) and an Android 12+ tablet.
- MG-S over USB on Android: the baud rate (1200 in the sample) and USB permission prompts.
- Physical loss: walking out of range or powering the scale off → the row shows Disconnected, and reconnect works.
- Zero on a stable empty pan; Zero while unstable → REQUEST_REJECTED is shown gracefully.
- The TARE key on the scale → `dataType` switches NET_NOT_TARED → NET.
- Two scales connected at once.
