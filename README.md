# Star Marketing — Trade Show App (React Native)

Cross-platform (iOS + Android tablet) rewrite of the Swift **StarMicSimpleApp** ("Star Marketing").
It is a product catalog plus a **Trade Show mode**: staff add demo products, connect Star printers,
print Star-branded sample receipts and check live printer status.

- **Platforms:** iPad and Android tablets, landscape only
- **Stack:** React Native 0.87 (New Architecture) · TypeScript strict · React Navigation 7 · Zustand 5
- **Version:** 2.0.0 (v2 adds Star MG-S / MG-T scales). See [CHANGELOG.md](CHANGELOG.md).
- **Printer SDK:** [`react-native-star-io10`](https://github.com/star-micronics/react-native-star-io10) 1.14.0 (StarXpand SDK)
- **Scale SDK:** StarMgsIO — iOS 1.5.3 (vendored xcframework), Android 1.5.1 (Maven `com.starmicronics:starmgsio`), bridged by app-local native modules
- **Bundle IDs:** iOS `com.starmicronics.tradeshowsoftware-oreo` · Android `com.starmicronics.tradeshowsoftware_oreo` (see [Bundle IDs](#bundle-ids))

---

## 1. Requirements

| Tool | Version |
| --- | --- |
| Node.js | ≥ 22.11 |
| npm | ≥ 10 |
| Xcode | 26.x (iOS 15.1+ deployment target — StarXpand minimum) |
| CocoaPods | via Bundler (`Gemfile` in repo) |
| Android Studio | with Android SDK Platform **37**, Build-Tools 37, NDK 27.1 |
| JDK | 17 |
| Devices | iPad (iPadOS 15.1+) · Android tablet (Android 8.0+, **BLE printers need Android 12+**) |

Follow the official [React Native environment setup](https://reactnative.dev/docs/set-up-your-environment) (CLI, not Expo) first.

## 2. Getting started

```bash
npm install
npm run pods          # iOS: bundle install && pod install
npm start             # Metro
npm run ios           # or open ios/StarTradeShow.xcworkspace in Xcode
npm run android
```

### Android Studio only (no terminal)

After `npm install` has been run once:

1. Android Studio → **Open** → select the `android` folder.
2. Wait for Gradle sync (the Build window prints `Using Node.js at …`).
3. **Build Variants** panel → set `app` to **release** (the JS bundle is built into the APK, so Metro isn't needed).
4. Pick your tablet or an emulator and press **Run ▶**.

The build finds Node by itself (`android/node-binary.gradle`: PATH, Homebrew, nodejs.org installer, Volta,
nvm, fnm, asdf). If it still can't, add `nodeBinary=/full/path/to/node` to `android/gradle.properties`.

Quality gates (run before every PR; CI should run the same):

```bash
npm run verify        # tsc --noEmit + eslint + jest
npm run format        # prettier
```

## 3. Printer SDK configuration

Most of this is already configured in the repo. It is listed so the team knows *why* each setting exists
(source: the [react-native-star-io10 README](https://github.com/star-micronics/react-native-star-io10#installation)
and [manual](https://star-m.jp/products/s_print/sdk/react-native-star-io10/manual/en/index.html)).

### iOS (`ios/StarTradeShow/Info.plist`) — ✅ configured

| Key | Needed for |
| --- | --- |
| `UISupportedExternalAccessoryProtocols` = `jp.star-m.starpro` | Bluetooth Classic (MFi) and USB/Lightning printers |
| `NSBluetoothAlwaysUsageDescription` | Bluetooth / BLE printers |
| `NSLocalNetworkUsageDescription` | LAN printers and discovery |
| `UISupportedInterfaceOrientations(~ipad)` = landscape | Landscape-only |
| `UIRequiresFullScreen`, `TARGETED_DEVICE_FAMILY = 2` | iPad-only, like the Swift app |

> ⚠️ **Apple MFi approval.** Apps that talk to MFi (Bluetooth Classic / Lightning) Star printers must be registered
> with Star's MFi program **before** App Store review:
> <https://star-m.jp/eng/products/s_print/apple_app_mfi.html>. BLE and LAN printers don't need it.
>
> BLE printers must be **paired** first: <https://star-m.jp/products/s_print/sdk/react-native-star-io10/manual/en/pairing.html>

### Android — ✅ configured

- `android/app/build.gradle`: `flatDir` repository pointing to `node_modules/react-native-star-io10/android/src/lib` (the SDK ships a local AAR).
- `minSdkVersion 26` (SDK minimum: Android 8.0), `compileSdkVersion 37` (required by the SDK's device library).
- `AndroidManifest.xml`: `BLUETOOTH_CONNECT`, `BLUETOOTH_SCAN` (`neverForLocation`), legacy Bluetooth/location permissions capped at API 30, tablet-only `<supports-screens>`, `sensorLandscape` activity, USB attach intent filters + `res/xml/device_filter.xml` / `accessory_filter.xml` (stops Android asking for USB permission on every plug-in).
- Runtime "Nearby devices" permissions are requested by `src/services/permissions.ts` right before discovery/connection.

> ⚠️ **Android 17 (targetSdk 37):** if you raise `targetSdkVersion` to 37, add the `ACCESS_LOCAL_NETWORK`
> permission and request it at runtime, otherwise LAN printing stops working
> ([Google docs](https://developer.android.com/privacy-and-security/local-network-permission)). The app currently targets 36.

### Diagnostic information

StarIO10 sends some diagnostic information to Star Micronics during certain API calls — see
[`DIAG_INFO.md`](https://github.com/star-micronics/react-native-star-io10/blob/master/DIAG_INFO.md).

### Scales (v2, StarMgsIO) — ✅ configured

| Platform | What | Where |
| --- | --- | --- |
| iOS | StarMgsIO 1.5.3 xcframework, vendored as a local pod | `ios/StarMgsIO/` (`StarMgsIO.podspec`) |
| iOS | RN bridge (Swift + `RCT_EXTERN_MODULE`) as a local pod | `ios/ScaleModule/` (`ScaleModule.swift`, `ScaleModule.m`) |
| iOS | Both pods in the Podfile → **run `cd ios && pod install` after pulling v2** | `ios/Podfile` |
| Android | `implementation("com.starmicronics:starmgsio:1.5.1")` | `android/app/build.gradle` |
| Android | RN bridge (Java) registered manually | `android/app/src/main/java/.../scale/`, `MainApplication.kt` (`add(ScalePackage())`) |
| Android | MG-S USB product IDs 4100–4102, 4136–4141 | `res/xml/device_filter.xml` |

- Both native modules register as `NativeModules.StarMgsIOModule` and emit the same events, named after the SDK
  callbacks (`StarMgsIO.onDiscoverScale`, `onConnectScale`, `onDisconnectScale`, `onReadScaleData`, `onUpdateSetting`,
  `onBluetoothStateChange`, `onError`). The contract lives in `src/native/ScaleNativeModule.ts`; the SDK comparison is
  in `docs/phase3b0-scale-sdk-analysis.md`.
- **Scope:** BLE on iOS and Android, USB (MG-S only) on Android, live weight / status / data type / comparator, zero
  point. **Not included:** output condition settings (Android-only SDK feature, deferred). There is **no tare API** in
  either SDK — tare with the scale's own TARE key.
- **Android 9+ only** (StarMgsIO minimum). On Android 8 scale rows show "Scales need Android 9 or later".
- **Demo without a scale:** set `appConfig.scale.useMock = true` (`src/config/appConfig.ts`) to use the built-in mock
  scale (also used automatically when the native module isn't linked, e.g. in Jest).
- **Updating the SDKs:** iOS — replace `ios/StarMgsIO/StarMgsIO.xcframework`, bump `s.version`, `pod install`.
  Android — bump the Maven version in `app/build.gradle`.

## 4. Project structure

```
src/
├── App.tsx                 # Providers + navigation container
├── assets/                 # images (registry in images/index.ts), fonts, print assets
├── components/             # Reusable, presentational UI (typed props, StyleSheet only)
├── config/appConfig.ts     # Timeouts, poll interval, storage keys, print constants
├── data/                   # Bundled catalog JSON + typed accessors (catalog.ts)
├── hooks/                  # usePrinter, usePrinterDiscovery, usePrinterStatus, screen view-models
├── i18n/strings.ts         # Every user-facing string
├── native/                 # ScaleNativeModule.ts (bridge contract) + ScaleMockModule.ts
├── navigation/             # Native stack + route param types
├── screens/                # One file per screen (presentational)
├── services/
│   ├── printer/            # ⬅ the ONLY place that imports react-native-star-io10
│   │   ├── PrinterService.ts
│   │   ├── *Mapper.ts      # SDK → app types (status, errors, descriptors)
│   │   └── receipts/       # SDK-free receipt templates + StarXpand command builder
│   ├── scales/             # ⬅ the ONLY place that imports src/native (ScaleService + iOS/Android adapters)
│   ├── permissions.ts
│   └── storage.ts          # AsyncStorage adapter for zustand persist
├── store/tradeShowStore.ts # Persisted trade-show list
├── theme/                  # Colors, typography, spacing, sizes
├── types/                  # Domain types (catalog, printer, trade show)
└── utils/                  # Pure helpers (model mapping, status rows, layout, alerts)
__tests__/                  # Jest: receipts, utils, store, screen smoke tests
docs/ADR-001-architecture.md
```

**Rules of the road**

1. Screens/components never import the SDK or `PrinterService` — they use hooks. ESLint enforces the SDK part (`no-restricted-imports`).
2. `PrinterService` methods never throw; they return `PrinterResult<T>` (`{ ok: true, value } | { ok: false, error }`).
3. No `any`, no inline style literals, no hard-coded colors or user-facing strings (ESLint + review).
4. New printer model? Update `src/utils/printerModels.ts` (catalog matching, 2-inch list) — nothing else.
5. New receipt? Add a template in `services/printer/receipts/sampleReceipts.ts` (pure data) and a test.

## 5. Screens

| Screen | Swift origin | Notes |
| --- | --- | --- |
| Splash | LandingPageViewController | Logo shrink/fade → Home |
| Home | HomeViewController | Catalog / Tradeshow, app + SDK version |
| Catalog | ViewController (Products tab) | Category dropdown, 3/2-column grid |
| Product Info | ProductInfoViewController | Features from `features.json` |
| Part Numbers | PartNumbersViewController | Full-screen modal |
| Trade Show | TradeShowMainViewController | Drag handles **and** Edit mode (↑/↓/Remove), Clear, Exit |
| Trade Show Category | TradeShowProductSelectionViewController | |
| Add Products | TradeShowAddProductViewController | Add/Remove toggles apply immediately |
| Devices (printer search) | SearchViewController | Progressive discovery on LAN/BT/BLE/USB, model check, "Success!" receipt |
| Device Status | DeviceStatusViewController | 5 s polling, external device 1/2 triggers |
| Scales (search) — v2 | ScaleViewController | BLE (+ USB on Android) search, MG-S / MG-T model check, pairs the scale with the row |
| Scale Output — v2 | ScaleOutputViewController | Live weight, stable/unstable, data type, comparator (MG-S), Zero, Connect/Reconnect. Closing it keeps the scale connected |

**Scale connection lifetime (v2):** Connect on a scale row → search → pick → Scale Output connects. The scale then
**stays connected** after going back; the row shows Connected and a red **Disconnect**. **Scale Output** is enabled
only while connected (disabled while connecting / reconnecting / disconnected; reconnect from the row's Connect). It disconnects only when you tap
Disconnect (the pairing is kept — Connect reconnects without searching), remove the item / Clear, or leave Trade Show
mode. Unexpected drops auto-reconnect (row shows "Reconnecting…", 3 attempts at 2 s / 4 s / 8 s, then Disconnected).
After an app restart, scales that were connected reconnect when Trade Show opens.

**Out of scope (by decision):** minigame, standalone BLE scanner (StarSCAN), scale output-condition settings,
Catalog "Print" tab, and the unreachable Settings / CloudPRNT / Print Options / BarcodeScan screens.
Scanner rows show product info with a "Connectivity coming in v2" note. Scales arrived in v2.

## 6. Hardware test checklist

Automated tests cover logic and rendering only. Before release, verify on real hardware:

- [ ] **Discovery** finds printers on LAN, Bluetooth (MFi, paired), BLE (paired, Android 12+), USB (iPad USB-C / Lightning, Android OTG).
- [ ] Android: denying "Nearby devices" shows the permission error; granting it lets discovery continue.
- [ ] **Model check:** connecting a TSP143IV to the mC-Print3 row shows "Device Setting Mismatch".
- [ ] **Connect** prints the "Success!" receipt with logo on each interface; row turns green and shows MAC (LAN) or the Bluetooth badge.
- [ ] **Retail / Hospitality / 39 mm** receipts on: mC-Print3 (3"), mC-Print2 / mPOP (2"), TSP654II, SM-L200.
- [ ] **TSP143III (graphic-only):** receipts print as images (text is rasterized in the app); barcode/QR are intentionally omitted; drawer kick still works.
- [ ] **mC-Label3 across its 1"–3" range** (e.g. 80, 58, 39, 25 mm media): layout switches 3" → 2" → 39 mm → 1"; nothing is cut off; no barcode/QR on 1" media.
- [ ] Logo image prints in **release** builds on both platforms (asset URI resolution; note A1).
- [ ] Barcode (Code128, HRI) and QR code scan correctly; barcode height looks right (5 mm).
- [ ] Retail receipt opens the cash drawer on channel 1.
- [ ] **CD5 on Android (USB):** Trade Show › CD5 row › Connect finds the drawer (USB only), connects without opening it, and **Open Drawer** pops it. Unplugging shows an error instead of hanging. Plugging it in doesn't ask for USB permission every time.
- [ ] **CD5 on iPad:** the row shows "open through a connected printer"; a printer-driven CD5 opens from the retail receipt / Device Status of the printer it's cabled to.
- [ ] **Device Status** updates within ~5 s when opening the cover, removing paper, opening the drawer; Offline when the printer is powered off.
- [ ] mPOP: "Trigger External Device 1" opens the drawer. mC-Print3 with a drawer on port 2: Device 2 enabled.
- [ ] mC-Label3: confirm the **raw `detectedPaperWidth` value** for each media width (note A3). The app assumes millimetres; if it reports something else, adjust `utils/paperWidth.ts` (layout thresholds: ≥72 → 3", ≥50 → 2", ≥30 → 39 mm, else 1").
- [ ] Two tablets printing to the same LAN printer: the second shows "in use", retry works.
- [ ] Trade-show list survives app restart; Exit clears it; drag + Edit-mode reorder both persist.
- [ ] Rotation between landscape-left/right; no portrait.

**Scales (v2)**

- [ ] iOS (iPadOS 26) and Android 12+: Trade Show › MG-S1501 / MG-S322 / MG-S8200 / MG-T30 row › Connect finds the scale over BLE; picking an MG-T for an MG-S row shows "Device Setting Mismatch".
- [ ] Scale Output connects, shows live weight with the scale's decimals and unit, Stable/Unstable, data type, and comparator on MG-S (hidden on MG-T).
- [ ] Going back from Scale Output keeps the scale connected (row: green Connected + red Disconnect); reopening Scale Output shows the weight immediately.
- [ ] Disconnect → row shows Disconnected + Connect and Scale Output is disabled; Connect reconnects without searching and re-enables it. During "Reconnecting…" Scale Output is disabled; if the drop happens while Scale Output is open, it stays open and resumes. Remove item / Clear / Exit Trade Show disconnect the scale.
- [ ] Power the scale off and on while connected → row shows "Reconnecting…" then Connected again; leave it off → Disconnected after ~15 s.
- [ ] Restart the app with a connected scale → it reconnects when Trade Show opens (iOS rescans for it automatically); a scale you disconnected stays disconnected.
- [ ] Zero on an empty, stable pan works; Zero while unstable shows "rejected — wait until stable".
- [ ] The scale's TARE key switches Data Type from "Net (not tared)" to "Net".
- [ ] Bluetooth off → clear "Bluetooth is off" message.
- [ ] Android: MG-S over USB (confirm the 1200 baud default) and no repeated USB permission prompts; Android 8 device shows the "Android 9 or later" note.
- [ ] Two scale rows paired to two scales; each Scale Output shows its own scale.

## 7. Known follow-ups

- Graphic-only printers (TSP100III series): text is rendered to images with a bundled 12×24 bitmap font (`services/printer/receipts/raster/`, regenerate with `python3 scripts/generate-bitmap-font.py`). Barcodes/QR codes are skipped on these printers; add an in-app barcode/QR renderer if they're needed.

- CD5 direct open uses the standard StarXpand drawer command (`DrawerBuilder.actionOpen`, channel 1) sent to the drawer over USB. If a CD5 firmware ignores it, the fallback is to open it through a printer (DK cable), which already works.
- Kiosk printers (SK1-2xx/3xx) are supported by StarXpand but their Connect button stays disabled to match the Swift app — flip `connectEnabled` in `utils/tradeShowRow.ts` to enable.
- Printable area for the 39 mm label on non-label printers (`appConfig.printer.label39mmPrintableAreaMm`) needs tuning on hardware.
- Scale output-condition settings (Android-only in the SDK) — deferred from v2.
- Scale native modules use the legacy bridge through React Native's interop layer (ADR decision 14); migrate to a Turbo Native Module when interop is removed — only `src/native/` and the native files change.
- BLE scanner (HID keyboard mode), per Phase 1 analysis.
- The WooCommerce API key/secret hard-coded in the Swift repo (`ViewController.testNetworkManager`) was **not** ported — **rotate it**; it is in the Swift repo's git history.

## Bundle IDs

The requested ID `com.starmicronics.tradeshowsoftware-oreo` is used as-is on iOS.
Android application IDs / Java packages **cannot contain hyphens**, so Android uses
`com.starmicronics.tradeshowsoftware_oreo`. Change both in one place each:
`ios/StarTradeShow.xcodeproj/project.pbxproj` (`PRODUCT_BUNDLE_IDENTIFIER`) and
`android/app/build.gradle` (`namespace` / `applicationId`, plus the Kotlin package folder).

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Android build: `Could not find :stario10:` | The `flatDir` block in `android/app/build.gradle` is missing, or `node_modules` wasn't installed. |
| Android Studio sync: `Exec failed, error: 2 (No such file or directory)` | Gradle couldn't start Node. Set `nodeBinary=/full/path/to/node` in `android/gradle.properties`, then **File › Sync Project with Gradle Files**. |
| Android debug build shows "Unable to load script" | Debug builds load JS from Metro (`npm start`). Use the **release** variant to run without Metro. |
| iOS: Bluetooth printer never discovered | Pair it in iOS Settings first; check `UISupportedExternalAccessoryProtocols`. |
| LAN discovery empty on iOS | Accept the Local Network prompt (Settings › Privacy › Local Network). |
| Custom fonts missing | Run `npm run link-assets`, then rebuild the native app. |
| iOS build: `No such module 'StarMgsIO'` / `ScaleModule` missing | Run `cd ios && pod install` (v2 added two local pods), then build the `.xcworkspace`. |
| Scale search finds nothing on iOS | Scale on and not connected to another device; Bluetooth on; allow Bluetooth for the app in Settings. |
| `Could not find com.starmicronics:starmgsio` | Android Studio needs internet access to Maven Central for the first sync. |
| `Reanimated` / worklets error on launch | Keep `react-native-worklets/plugin` last in `babel.config.js`; reset Metro cache (`npm start -- --reset-cache`). |
