# Star Marketing — Trade Show App (React Native)

Cross-platform (iOS + Android tablet) rewrite of the Swift **StarMicSimpleApp** ("Star Marketing").
It is a product catalog plus a **Trade Show mode**: staff add demo products, connect Star printers,
print Star-branded sample receipts and check live printer status.

- **Platforms:** iPad and Android tablets, landscape only
- **Stack:** React Native 0.87 (New Architecture) · TypeScript strict · React Navigation 7 · Zustand 5
- **Printer SDK:** [`react-native-star-io10`](https://github.com/star-micronics/react-native-star-io10) 1.14.0 (StarXpand SDK)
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
├── navigation/             # Native stack + route param types
├── screens/                # One file per screen (presentational)
├── services/
│   ├── printer/            # ⬅ the ONLY place that imports react-native-star-io10
│   │   ├── PrinterService.ts
│   │   ├── *Mapper.ts      # SDK → app types (status, errors, descriptors)
│   │   └── receipts/       # SDK-free receipt templates + StarXpand command builder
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

**Out of scope for v1 (by decision):** minigame, scales (StarMgsIO), standalone BLE scanner (StarSCAN),
Catalog "Print" tab, and the unreachable Settings / CloudPRNT / Print Options / BarcodeScan screens.
Scale and scanner rows show product info with a "Connectivity coming in v2" note.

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

## 7. Known follow-ups

- Graphic-only printers (TSP100III series): text is rendered to images with a bundled 12×24 bitmap font (`services/printer/receipts/raster/`, regenerate with `python3 scripts/generate-bitmap-font.py`). Barcodes/QR codes are skipped on these printers; add an in-app barcode/QR renderer if they're needed.

- CD5 direct open uses the standard StarXpand drawer command (`DrawerBuilder.actionOpen`, channel 1) sent to the drawer over USB. If a CD5 firmware ignores it, the fallback is to open it through a printer (DK cable), which already works.
- Kiosk printers (SK1-2xx/3xx) are supported by StarXpand but their Connect button stays disabled to match the Swift app — flip `connectEnabled` in `utils/tradeShowRow.ts` to enable.
- Printable area for the 39 mm label on non-label printers (`appConfig.printer.label39mmPrintableAreaMm`) needs tuning on hardware.
- v2: scales (native module around StarMgsIO) and BLE scanner (HID keyboard mode), per Phase 1 analysis.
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
| `Reanimated` / worklets error on launch | Keep `react-native-worklets/plugin` last in `babel.config.js`; reset Metro cache (`npm start -- --reset-cache`). |
