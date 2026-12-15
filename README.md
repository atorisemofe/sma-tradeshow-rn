# Star Marketing — Trade Show App (React Native)

Cross-platform (iOS + Android tablet) rewrite of the Swift **StarMicSimpleApp** ("Star Marketing").
It is a product catalog plus a **Trade Show mode**: staff add demo products, connect Star printers,
print Star-branded sample receipts and check live printer status.

- **Platforms:** iPad and Android tablets, landscape only
- **Stack:** React Native 0.87 (New Architecture) · TypeScript strict · React Navigation 7 · Zustand 5
- **Version:** 2.0.0 (v2 adds Star MG-S / MG-T scales). See [CHANGELOG.md](CHANGELOG.md).
- **Printer SDK:** [`react-native-star-io10`](https://github.com/star-micronics/react-native-star-io10) 1.14.0 (StarXpand SDK)
- **Scale SDK:** StarMgsIO — iOS 1.5.3 (vendored xcframework), Android 1.5.1 (Maven `com.starmicronics:starmgsio`), bridged by app-local native modules
- **Bundle IDs:** iOS `com.starmicronics.tradeshowsoftware-reactnative` · Android `com.starmicronics.tradeshowsoftware_oreo` (see [Bundle IDs](#bundle-ids))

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

### Barcode scanners (v2.1, StarSCAN) — ✅ configured

| Platform | What | Where |
| --- | --- | --- |
| iOS | StarSCAN.framework 1.0.1 (static, **arm64 device-only**) + RN bridge, one local pod | `ios/ScannerModule/` (`Frameworks/StarSCAN.framework`, `ScannerModule.swift`, `ScannerModule.m`) |
| iOS | Pod in the Podfile → **run `cd ios && pod install` after pulling v2.1** | `ios/Podfile` |
| Android | smsdk V1.0.3 + serial-port, vendored as source Gradle modules | `android/starscan/` (`settings.gradle`, `app/build.gradle`) |
| Android | RN bridge (Java) registered manually | `android/app/src/main/java/.../scanner/`, `MainApplication.kt` (`add(ScannerPackage())`) |
| Android | Star vendor ID 1305 (scanner PIDs aren't published) | `res/xml/device_filter.xml` |

- Both native modules register as `NativeModules.StarScannerModule` and emit `ScannerBarcodeReceived`,
  `ScannerConnectionChange`, `ScannerError` and `ScannerDeviceFound` with identical payloads
  (`src/native/ScannerNativeModule.ts`; SDK comparison in `docs/phase3c0-scanner-sdk-analysis.md`).
- **Supported models:** iOS — BSH-20B and BSH-32B over Bluetooth LE (the models the StarSCAN iOS SDK supports).
  Android — every Star USB scanner (BSH-20U, BSD-40U, BSH-32U, the BSH-32B through its USB cradle; the BSH-20B over its
  USB cable is to be confirmed on hardware). On iPad, USB-only scanner rows say "Connects to Android tablets over USB".
- **Pairing (iOS):** Connect first offers any scanner already paired with this iPad (one tap, no codes). Otherwise:
  step 1 shows Star's **BLE-mode setup code** (bundled at `src/assets/images/scanner/starscan-ble-mode.png`, from the
  StarSCAN iOS SDK README) — BSH-20B / BSH-32B scanners ship in Bluetooth keyboard (HID) mode, and the SDK only receives scans in
  BLE mode; step 2 shows the SDK's iPad pairing code (2D Data Matrix or 1D Code 128). The SDK then reconnects by itself.
  If scans only appear when a text field has the cursor, the scanner is still in keyboard mode: scan the step 1 code.
- **Pairing (Android):** Connect lists the plugged-in Star USB scanners; tap one and allow USB access.
- **Scanner mode:** the USB scanner must be in **USB COM (CDC)** or **USB HID-POS** mode — not keyboard (HID-KBW) mode — to
  talk to the SDK. The BSH-20B / BSH-32B must be in BLE mode for the iOS SDK (step 1 of the iPad pairing screen switches it).
- **One Star USB device at a time** on Android is safest: identical scanners share an id, and the SDK is limited to
  the chosen device only by its USB device name.
- **Where scans go:** the Scanner Output screen shows one text box; every scan appears on its own line (no tapping, no
  on-screen keyboard), with a scan count and Clear. The connection is app-wide and stays up when you leave the screen.
  (`useScannerField` / `ScannerProvider` can route scans to a focused field elsewhere if ever needed; nothing uses it now.)
- **Simulator / emulator:** the framework has no simulator slice, so it is linked for device builds only and the app uses
  the mock scanner. Force the mock with `appConfig.scanner.useMock = true`; set `appConfig.scanner.showDevScanButton`
  to `__DEV__` for a floating **Scan** button that injects a sample scan (long-press: simulate a drop / reconnect).
- **Vendored Android SDK patches:** three small fixes marked `[SMA patch]` (see `android/starscan/README.md`): explicit
  PendingIntent (Android 14 crash), open only the chosen device, and stop a leaked timer thread on close.

### Stations (v2.2) — printer + cash drawers + scanner

A **station** groups the devices on one counter: a **printer** (required), up to **two cash drawers** on the printer's
**DK port** — **Channel 1** and **Channel 2** (v2.3; each optional, the second on a dual-drawer Y cable; the mPOP's
built-in drawer is used automatically) — and a **scanner** (optional). While the
station is connected the app **holds the printer connection open**, so:

- the channel 1 drawer's **Open / Closed** state updates live, and each drawer's **Open Drawer** opens it without
  printing (channel 2 shows its state only on printers that report detailed drawer status);
- a USB scanner **plugged into the printer** sends its scans to **Scanner Output** (StarXpand input device) — on
  mC-Print2, mC-Print3, mPOP, mC-Label2, mC-Label3, TSP100IV and TSP100IV SK, over LAN, Bluetooth or USB, on iPad and
  Android (this is also how a USB scanner works with an iPad);
- Test Print, Status and Open Drawer use the held connection, so they're enabled **only while the station is
  connected** (no "printer in use" clashes with another tablet).

A station scanner can also use its **own connection** ("Direct": BLE on iPad, USB on Android). DK-port printers:
mC-Print2/3, mC-Label2/3, TSP100III/IV (+SK), TSP650II, TSP700II, TSP800II, SP700. Mobile printers and kiosks have no
DK port.

**Using it:** **+** → **New Station** → name it, then fill each slot in one step: **Choose** lists the **catalog**
(adds a new product that belongs to this station) and, when you have them, standalone rows **from your list** (moves
that row, with its pairing, into the station) → Save. A station's products belong to it: a product swapped out of a
slot, or a deleted station, removes those products. The same product can be in several stations and as standalone
rows at the same time — each copy has its own pairing. Pairing a printer, scale or scanner that another row or
station already uses shows a warning (only one of them can be connected at a time). A new station connects as soon as its printer is paired: right away if it
already is, otherwise **Pair Printer** / **Connect** runs the printer search and the station connects when you pick
the printer. The connection is then held; it reconnects automatically (2 / 4 / 8 s) and when Trade Show opens. **Disconnect**
keeps the printer pairing. **Edit Station** changes slots, renames, forgets the printer pairing or deletes the station
(together with its products). Stations and rows reorder together with the ≡ drag handle.

Code: `services/stations/StationConnectionManager.ts` (held links), `PrinterService.openSession/closeSession`,
`utils/stations.ts` (capabilities, list order), `components/StationCard.tsx`, `screens/StationEditorScreen.tsx`.

### mC-Connect Drawer (v2.3) — networked controller for up to four drawers

The **mC-Connect Drawer** (Cash Drawers catalog) connects the app directly to cash drawers, without a printer. Its
Trade Show row: **Connect** runs the device search (LAN / Wireless LAN, Bluetooth LE, USB; the model must be
`mC_Connect_Drawer`), pairs it without printing, and then **holds the connection** like a station (auto-reconnect,
reconnect when Trade Show opens; **Disconnect** keeps the pairing, remove the row to forget it). While connected the row
shows one line per **drawer plugged into it** — Drawer 1–4 = drawer channels 1–4, with Open / Closed when reported —
each with its own **Open Drawer**. Drawers plugged in or unplugged later show up / disappear (detailed drawer status
events, plus a status read every 3 s). If the device doesn't report which ports are in use, all four are listed.
It is a standalone row for now (not a station slot).

Code: `drawerControllerConnections` in `services/stations/StationConnectionManager.ts`, `utils/drawerPorts.ts`,
`utils/tradeShowRow.ts` (`drawerLines`), `components/TradeShowRow.tsx`.

### POS Shop (v2.5) — a demo retail checkout

A third mode from Home. **POS Shop** is a pretend shop: 24 illustrated products in three categories (**Coffee &
Drinks**, **Food & Snacks**, **Retail Shop**), a cart, and checkout by **Cash** or **Credit**. No real payment is
taken.

- **Sale flow:** tap a product or scan its barcode → cart (− / + per line, subtotal, tax, total) → **Pay** →
  Cash (quick amounts: exact, next $1 / $5 / $10 / $20, $50, $100, or type an amount) or Credit (present card →
  processing → approved with a fake card and approval code) → the receipt prints, and **cash always opens the cash
  drawer** (credit never does) → Change Due screen, which closes by itself once the drawer is shut.
- **Cart buttons:** **Void** (clear the cart), **No Sale** (open the drawer), **Reprint** (last receipt, marked
  `*** REPRINT ***`).
- **Barcodes:** every product has an in-store EAN-13 (prefix 200). **Barcodes** (header) shows them on screen and
  prints them as a barcode sheet, so the scanner can ring items up. Receipts end with a Code 128 of the transaction
  number.
- **POS Settings** sets up its own station, separate from Trade Show: store name, receipt header, tax rate
  (default 6.625 %), currency symbol; the **receipt printer** (device search; any printer model); the **cash drawer**
  (none / on the printer's DK port, channel 1 or 2 / an mC-Connect Drawer, channels 1–4); the **scanner** (none /
  via the printer, on printers that pass scans / Direct, paired like Scanner Output). Status dots, Connect /
  Disconnect, Test Print, Open Drawer and Print Barcodes. The station reconnects when POS Shop opens.
- Products, prices and settings are in `data/posProducts.ts` and `store/posStore.ts` (persisted as `pos-shop`).
  The illustrations are drawn as SVG in `scripts/pos-art/art.py`; regenerate the PNGs in `src/assets/images/pos/`
  with `python3 scripts/pos-art/art.py /tmp/pos-svg && node scripts/pos-art/render.js /tmp/pos-svg src/assets/images/pos`.

Code: `screens/Pos*.tsx`, `components/Pos*.tsx`, `hooks/usePos.ts`, `hooks/usePosDeviceFlow.ts`, `utils/pos.ts`,
`utils/posStation.ts`, `utils/code128.ts`, `services/printer/receipts/posReceipt.ts`.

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
| Home | HomeViewController | Catalog / Tradeshow / POS Shop, app + SDK version |
| Catalog | ViewController (Products tab) | Category dropdown, 3/2-column grid |
| Product Info | ProductInfoViewController | Features from `features.json` |
| Part Numbers | PartNumbersViewController | Full-screen modal |
| Trade Show | TradeShowMainViewController | Drag handles; swipe right-to-left → Delete, left-to-right → Edit (stations); Clear, Exit |
| Trade Show Category | TradeShowProductSelectionViewController | |
| Add Products | TradeShowAddProductViewController | Add/Remove toggles apply immediately |
| Devices (printer search) | SearchViewController | Progressive discovery on LAN/BT/BLE/USB, model check, "Success!" receipt |
| Device Status | DeviceStatusViewController | 5 s polling, external device 1/2 triggers |
| Scales (search) — v2 | ScaleViewController | BLE (+ USB on Android) search, MG-S / MG-T model check, pairs the scale with the row |
| Scale Output — v2 | ScaleOutputViewController | Live weight, stable/unstable, data type, comparator (MG-S), Zero, Connect/Reconnect. Closing it keeps the scale connected |
| POS Shop — v2.5 | (new) | Category chips, search, product grid; cart panel; scan-to-cart. Header: Barcodes, Settings |
| Checkout — v2.5 | (new) | Modal: Cash (quick tenders, change) or Credit (simulated approval) |
| POS Settings — v2.5 | (new) | Shop details; receipt printer, cash drawer and scanner for the POS station |
| Barcodes — v2.5 | (new) | Product barcodes by category; Print Barcodes |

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
- [ ] Trade-show list survives app restart; Exit clears it; drag reorder persists.
- [ ] Swipe a row / station right-to-left → red Delete (tap → confirm → removed; a full swipe never deletes). Swipe a station left-to-right → Edit opens the editor. Only one swiped row stays open. VoiceOver offers Delete / Edit as actions.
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

**Barcode scanners (v2.1)**

- [ ] iPad + BSH-32B (factory/keyboard mode): Connect → step 1 BLE-mode code → Next → step 2 pairing code; scanning it pairs within a few seconds and opens Scanner Output (try the 1D code too). Leaving the pairing screen stops the pairing scan.
- [ ] Scanner Output: each scan (e.g. a product's S/N barcode) appears on a new line, the box scrolls to the newest scan, and the count goes up. No stray characters (CR/LF) at the end. Clear empties it.
- [ ] Power the BSH-32B off/on → row shows Connecting then Connected again without re-pairing. Restart the app → it reconnects by itself.
- [ ] Disconnect → Scanner Output disabled, scans ignored; Connect → reconnects **without** showing the pairing code (confirms the soft disconnect keeps the SDK pairing).
- [ ] Add the BSH-32B product as a new row while the scanner is already paired and on → Connect shows "Already paired with this iPad" → tap it → Scanner Output, no codes.
- [ ] Watch for any SDK-owned alert on iPad (e.g. a "multi-device" alert) and note its text.
- [ ] Bluetooth off / denied → explanation with Open Settings.
- [ ] Android + BSH-20U, BSD-40U, BSH-32U and BSH-32B in its USB cradle (USB COM and USB POS mode): Connect lists the scanner; Allow → Connected; Deny → "USB permission denied" with the replug recovery steps.
- [ ] Unplug while connected → Connecting; plug back in → Connected again (a permission prompt may appear once).
- [ ] With an MG-S scale or a USB printer also plugged in, the scanner still opens and the other device keeps working.
- [ ] Barcodes with non-ASCII data (e.g. a UTF-8 QR code) decode correctly.
- [ ] (v2.4) iPad + BSH-20B: same pairing steps as the BSH-32B (the step 1 BLE-mode code switches it), then Scanner
  Output; also as a station's Direct scanner.
- [ ] (v2.4) Android + BSH-20B on its USB charging cable: does Connect list it? If not, its Android row needs a
  "Bluetooth on iPad" note instead of Connect.

**Stations (v2.2)**

- [ ] **+ → New Station**: mC-Print3 + CD3 + BSD-40U (via printer). Connect → card shows Connected, drawer Closed.
- [ ] Open Drawer pops the drawer without printing; opening/closing it by hand flips Open / Closed within a second.
- [ ] Plug the BSD-40U / BSH-20U into the mC-Print3's USB port → Scanner Output fills one line per scan. Unplug → "Plug the scanner into the printer"; plug back in → scans resume. Repeat on TSP100IV, mC-Label3, mPOP, mC-Print2, mC-Label2, TSP100IV SK.
- [ ] Same station on iPad and on Android, over LAN, Bluetooth and USB to the printer.
- [ ] New station with an unpaired printer → Pair Printer → pick the printer → back on the card it's already Connected.
- [ ] While Disconnected, Test Print / Status / Open Drawer are greyed out and the printer scanner reads "Connect the station"; after Connect they work (no "printer in use").
- [ ] Power the printer off while connected → Reconnecting…, then Connected when it's back (or Disconnected after ~15 s).
- [ ] Leave Trade Show and come back → connected stations reconnect; a disconnected station stays disconnected.
- [ ] Direct scanner in a station (BSH-32B on iPad): Connect also connects the scanner; Disconnect releases both.
- [ ] mPOP station shows the built-in drawer; SM-L200 station has no drawer slot and no "Via printer".
- [ ] Edit a connected station (switch scanner Via printer ↔ Direct) → takes effect without reconnecting by hand.
- [ ] New Station with an empty list: Choose → pick mC-Print3 from the catalog → the slot fills immediately (no extra Choose).
- [ ] Two stations each with an mC-Print3, plus a standalone mC-Print3 row (Add Products shows "3 in list").
- [ ] Pair a second mC-Print3 copy to the printer another copy uses → "Already Paired" warning; Cancel keeps things as they were.
- [ ] A standalone paired row shows under "From your list"; picking it moves it (still paired) into the station.
- [ ] Delete a station → its products are removed too; swapping a slot's product removes the old one.

**Second cash drawer (v2.3)**

- [ ] Station with CD3 on Channel 1 and a second CD3 on Channel 2 (Y cable on the DK port): each Open Drawer pops the
  right drawer. Repeat on mC-Print3, TSP100IV, mC-Label3, mC-Label2 and one older model (TSP650II / SP700).
- [ ] Channel 2 line: Open / Closed appears only if the printer reports it; otherwise "DK port · Channel 2" and Open
  still works. Opening channel 1 by hand still flips its Open / Closed.
- [ ] Only Channel 2 filled (Channel 1 empty) → the card shows one drawer line that opens channel 2.
- [ ] Switch the station printer to an SM-L200 or mPOP → both drawer slots go (mPOP shows the built-in drawer); Save
  removes the old drawers.
- [ ] Existing stations from 2.2 open with their drawer on Channel 1 and an empty Channel 2.

**mC-Connect Drawer (v2.3)**

- [ ] Add it from Cash Drawers → Connect → the search lists it over LAN, Bluetooth LE and USB (iPad and Android);
  picking a printer instead shows "Device Setting Mismatch". Pairing prints nothing and the row shows Connected.
- [ ] With drawers on some ports, only those drawers are listed; each Open Drawer pops the right drawer (channels 1–4).
- [ ] Plug a drawer in / unplug one while connected → its line appears / disappears within a few seconds.
- [ ] Open a drawer by hand → its line flips to Open, then Closed when shut.
- [ ] Power it off → Reconnecting…, then Connected when it's back; leave and reopen Trade Show → it reconnects;
  Disconnect → stays disconnected (still paired) until Connect.

**POS Shop (v2.5)**

- [ ] POS Settings → Choose Printer finds and confirms a printer (prints "Success!"); picking a cash drawer or the
  mC-Connect Drawer for the printer slot shows a mismatch.
- [ ] Cash sale: receipt prints (items, tax, total, tendered, change, Code 128 transaction number) and the drawer
  opens; closing the drawer closes the Change Due screen. Repeat with the drawer on channel 2 and on an
  mC-Connect Drawer (channels 1–4).
- [ ] Credit sale: receipt shows card brand, XXXX + last 4 and approval code; the drawer does **not** open.
- [ ] No Sale opens the drawer; Reprint prints the last receipt with `*** REPRINT ***`; Void empties the cart.
- [ ] Print the barcode sheet; scanning a product's barcode (via printer on mC-Print3 / mPOP, and Direct with a
  BSH-20B / BSH-32B) adds it to the cart; an unknown barcode shows "Item Not Found".
- [ ] Receipt and barcode sheet on a 2-inch printer (mC-Print2 / SM-L200) and a TSP100III (graphic-only: the Code 128
  prints as an image and scans).
- [ ] Leave POS Shop → the station disconnects; reopen → it reconnects. Trade Show stations are unaffected.

## 7. Known follow-ups

- Graphic-only printers (TSP100III series): text is rendered to images with a bundled 12×24 bitmap font (`services/printer/receipts/raster/`, regenerate with `python3 scripts/generate-bitmap-font.py`). Code 128 barcodes are drawn in the app too (v2.5); QR codes are still skipped on these printers.

- CD5 direct open uses the standard StarXpand drawer command (`DrawerBuilder.actionOpen`, channel 1) sent to the drawer over USB. If a CD5 firmware ignores it, the fallback is to open it through a printer (DK cable), which already works.
- Kiosk printers (SK1-2xx/3xx) are supported by StarXpand but their Connect button stays disabled to match the Swift app — flip `connectEnabled` in `utils/tradeShowRow.ts` to enable.
- Printable area for the 39 mm label on non-label printers (`appConfig.printer.label39mmPrintableAreaMm`) needs tuning on hardware.
- Scale output-condition settings (Android-only in the SDK) — deferred from v2.
- Scale native modules use the legacy bridge through React Native's interop layer (ADR decision 14); migrate to a Turbo Native Module when interop is removed — only `src/native/` and the native files change.
- Stations: two copies paired to the same physical printer can't both hold a connection (the app warns when pairing).
- Scanners: AIM symbology prefix (symbology is `UNKNOWN` for now); BSH-20B over USB on Android (unconfirmed); scanners in HID keyboard mode
  are not handled by the SDK path.
- iOS scanner Disconnect is "soft" (scans stop, the SDK keeps its pairing so Connect works without re-pairing). If the
  scanner should also drop its Bluetooth link, add a "Forget scanner" action that calls `clearConnect`.
- The WooCommerce API key/secret hard-coded in the Swift repo (`ViewController.testNetworkManager`) was **not** ported — **rotate it**; it is in the Swift repo's git history.

## Bundle IDs

iOS uses `com.starmicronics.tradeshowsoftware-reactnative` (v2.3; the original
`com.starmicronics.tradeshowsoftware-oreo` is registered to a different Apple developer team, so it can't be used
for TestFlight under team GREXQXP335).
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
