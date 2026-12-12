# ADR-001: Architecture of the Star Marketing React Native app

- **Status:** Accepted
- **Date:** 2026-09-23
- **Context:** Converting the iPad-only Swift app *StarMicSimpleApp* ("Star Marketing") to a React Native app for iOS and Android tablets. See the Phase 1 analysis (project doc `phase1-analysis.md`) for the full inventory.

## Decisions

### 1. React Native CLI (bare), not Expo
`react-native-star-io10` ships native iOS/Android code and a local Android AAR that needs a Gradle `flatDir`
repository, Info.plist accessory protocols and USB intent filters. Star documents and tests the bare CLI setup;
using it keeps the SDK setup identical to Star's sample app and support answers.
*Trade-off:* the team maintains `ios/` and `android/` directly (no managed prebuild).

### 2. Rewrite the hardware layer on StarXpand instead of porting line by line
The Swift app used the **legacy StarPRNT SDK** (`SMPort`, `ISCBBuilder`, `StarPrinterStatus_2`). The RN SDK is
StarXpand, which works differently: discovery returns printer objects, `print()` checks printer state itself, and
the SDK picks the emulation (StarPRNT, StarGraphic, …) from the connected model. As a result:
- the 40-line port-name → model string tables are replaced by the typed `StarPrinterModel` enum (`utils/printerModels.ts`);
- the begin/end checked-block write loops are replaced by one `print()` call;
- graphic-only printers (TSP100III series, StarGraphic emulation) still can't print text, so the app rasterizes text itself (see decision 11).

### 3. One service owns the SDK: `src/services/printer/PrinterService.ts`
- It is the only module (with its mappers and command builder) that imports `react-native-star-io10`. ESLint's
  `no-restricted-imports` rule enforces this.
- Public methods (`discoverPrinters`, `stopDiscovery`, `connectPrinter`, `getStatus`, `print`, `openDrawer`,
  `getSdkVersion`) **never throw**. They return `PrinterResult<T> = { ok: true, value } | { ok: false, error }`,
  where `error.code` is a closed union (`notFound`, `inUse`, `unprintable`, …) mapped to user-facing text in
  `strings.errors`.
- SDK types are converted at the boundary (`statusMapper`, `descriptorMapper`, `errorMapper`). This also absorbs
  SDK quirks, for example status detail fields arriving as `null` from the native module.

*Why:* the app can switch SDK versions, or mock the SDK in tests (`__tests__/printerService.test.ts`), without
touching UI code. Screens can't forget a try/catch.

### 4. Short-lived connections, serialised per printer
Each operation runs `open → work → close → dispose`, and operations on the same printer are queued with a
per-printer promise lock. Starting any printer operation also stops a running discovery.
*Why:* at a trade show several tablets share printers, and LAN printers accept one host at a time. Holding
connections open (the other option considered for Device Status) would lock other tablets out and complicate
reconnect after sleep or Wi-Fi drops. This also matches the Swift app's getPort/releasePort pattern.
*Trade-off:* Device Status polling opens a connection every 5 s. This is acceptable for LAN, and noticeably
slower over Bluetooth. If that becomes a problem, add an opt-in held connection with `PrinterDelegate` events
behind the same `usePrinterStatus` hook.

### 5. Hooks are the UI's only door to hardware and state logic
`usePrinter`, `usePrinterDiscovery` and `usePrinterStatus` wrap the service with loading and error state. Screen
view-model hooks (`useTradeShowActions`, `usePrinterConnectionFlow`, `useDeviceStatus`, …) hold the flows (confirm
→ verify → save). Screens and components are presentational. Pure derivations, such as which buttons a
trade-show row shows or which status rows to display, live in `utils/` and are unit-tested.

### 6. Zustand + persist for the trade-show list
The Swift app kept four parallel `UserDefaults` arrays plus a global `currentPorts` array, all kept in sync by
index. One typed `TradeShowItem[]` in `store/tradeShowStore.ts` replaces them. Each item owns its
`PrinterDescriptor`, which removes index-mismatch bugs. It is persisted with zustand's `persist` middleware on a
dedicated AsyncStorage v3 database. Hydration is gated in the UI, is failure-tolerant, and drops items whose
product no longer exists in the bundled catalog.
*Why Zustand:* small API that is easy for the team to read, selectors avoid re-render storms, and it needs no
provider. Redux Toolkit was judged too heavy for one persisted list.

### 7. React Navigation 7, single native stack
The Swift app pushed every screen onto one `UINavigationController`, so one native stack mirrors it. v7 was used
instead of the originally requested v6: v6 has been frozen since 2024, and v7 supports React 19 / RN 0.87 with a
near-identical API. The Catalog tab bar was removed together with its developer-only "Print" tab. Part Numbers
is a `fullScreenModal`, as in the Swift app.

### 8. Receipts are data, commands are generated
Receipt templates (`receipts/sampleReceipts.ts`) are pure functions that return `ReceiptBlock[]` for a layout
(3", 2", 39 mm). `commandBuilder.ts` is the only place that turns blocks into StarXpand commands. Templates are
testable without the SDK, and tests assert that every line fits the paper width. The Nintendo-themed samples were
replaced with Star-branded content marked "SAMPLE RECEIPT".

### 9. Assets
- Product photos were downscaled from the asset catalog (some originals were 10–15 MB). Static `require` calls
  live in one registry (`assets/images/index.ts`).
- The receipt logo is a Metro asset whose URI is passed to `ImageParameter`. The SDK resolves http/file URIs and
  Android drawable names natively, so one copy works in dev and release.
- The variable Montserrat and Open Sans fonts were instanced to static weights, because Android handles variable
  font weights poorly.

### 10. Code-quality guardrails
- TypeScript strict plus `noUncheckedIndexedAccess`, `noImplicitReturns` and `noFallthroughCasesInSwitch`.
  `noUnusedLocals` and `noImplicitOverride` stay off because the SDK ships `.ts` sources that tsc type-checks and
  that fail them; ESLint covers unused variables instead.
- ESLint rules: `no-explicit-any`, `react-native/no-inline-styles`, `react-native/no-color-literals`, and the SDK
  import restriction.
- Styles use `StyleSheet.create` everywhere. The only style values passed inline are `Animated` values, which
  can't be static.
- All colours, sizes and typography come from `theme/theme.ts`. All copy comes from `i18n/strings.ts`.

### 11. In-app text rasterization for graphic-only printers
TSP100III-series printers only print raster images. Instead of pre-rendered receipt images or a native/canvas
dependency, `receipts/raster/` renders the same `ReceiptBlock`s into a 1-bit bitmap using a bundled 12×24 bitmap
font (DejaVu Sans Mono; Star "Font A" metrics, so the character-per-line limits stay valid). The bitmap is encoded
as PNG in pure TypeScript and passed to `ImageParameter` as base64, which is what Star's own graphic sample does.
Graphic-only is detected from the model list and, as a fallback, from the emulation the SDK reports after `open()`.
Barcode and QR blocks are skipped on these printers.
*Why:* dynamic content (dates, model, MAC) keeps working, output is deterministic and unit-testable, and there
are no extra native modules. *Trade-off:* bitmap-font text is less crisp than printer fonts; only ASCII is supported.

### 12. mC-Label3 media range
The mC-Label3 accepts 1"–3" media, so layout is chosen from the detected width: ≥72 mm → 3", ≥50 mm → 2",
≥30 mm → 39 mm, otherwise a 1-inch layout (14 characters, smaller logo, no barcode/QR). Templates wrap or stack
lines so every layout fits; tests enforce this for all templates and layouts.

### 13. CD5 cash drawer: direct USB on Android, printer-driven on iOS
The Max Series CD5 replaced the SMD2 in the catalog. It is both printer-driven (DK port) and USB, and StarXpand 1.14
exposes it as the `CD5` model (`StarCD5` emulation). The SDK reaches it over USB on Android only, so:
- **Android:** the CD5 trade-show row gets Connect (USB-only discovery; the connection is verified without opening the
  drawer) and **Open Drawer** (the same `DrawerBuilder.actionOpen` command, channel 1, sent to the drawer).
- **iOS:** the row stays info-only with a note that the drawer opens through a connected printer.
It reuses `PrinterService`, the per-device lock and `PrinterDescriptor` (a CD5 is stored like a USB printer), so no
new service or store shape was needed. Which drawers support this lives in one set in `utils/printerModels.ts`.
*Considered:* offering both direct and printer pairing on Android — rejected for v1 (more UI, more to test).

### 14. Scales (v2): StarMgsIO through app-local native modules
- **Bridge:** legacy native modules (`RCT_EXTERN_MODULE` + `RCTEventEmitter` in Swift, `ReactContextBaseJavaModule` +
  `RCTDeviceEventEmitter` in Java) running through React Native 0.87's interop layer, which is on by default on both
  platforms. A Turbo Native Module was considered (typed end to end, future-proof) and deferred: the JS contract is the
  same, so migrating later only touches `src/native/` and the two native files.
- **One contract:** both modules register as `StarMgsIOModule` and emit identical events named after the SDK callbacks'
  common root (`StarMgsIO.onReadScaleData`, …), so Star's release notes map straight to the code. Enums use the Android
  SDK's UPPER_SNAKE names on both platforms; errors use one table keyed by the SDK's own numbers (100–106/200 are the
  same on iOS and Android).
- **Layers:** `src/native/ScaleNativeModule.ts` (typed bridge, falls back to `ScaleMockModule`) → `IScaleAdapter`
  (`ScaleIOSAdapter` / `ScaleAndroidAdapter` hold platform quirks: Bluetooth state, permissions, Android 9+, USB) →
  `ScaleService` (picked by `Platform.OS`, never throws) → hooks (`useScaleDiscovery`, `useScaleOutput`). ESLint
  restricts `src/native` imports to `src/services/scales`.
- **Connection lifetime (revised after first hardware test):** a connected scale stays connected for the Trade Show
  session. `ScaleConnectionManager` (services layer) holds the links, auto-reconnects unexpected drops (3 attempts:
  2 / 4 / 8 s) and exposes snapshots for `useSyncExternalStore` (status map changes only on status changes, so the
  list doesn't re-render per reading). Disconnect keeps the pairing (`scaleAutoConnect = false`); removing the item,
  Clear, and leaving Trade Show disconnect; auto-connect items reconnect when Trade Show opens. The first version
  connected only while Scale Output was open (Swift parity); no native changes were needed to switch.
- **iOS SDK packaging:** the xcframework is vendored as a local pod (`ios/StarMgsIO`), and the bridge is a second local
  pod (`ios/ScaleModule`) so it builds through CocoaPods without editing the Xcode project.
- **Worked-around SDK behaviour (iOS 1.5.3, verified by disassembly):** `scanForScales` is ignored until the SDK's own
  Bluetooth manager is powered on and is never retried, so the module re-issues it every 0.5 s while scanning is wanted;
  `connectScaleWithIdentifier:` only works for scales scanned in the current session, so saved scales are reconnected
  by scanning for them first.
- **Deferred:** output-condition settings (Android-only SDK feature).

### 15. Barcode scanners (v2.1): StarSCAN through app-local native modules
- **Same shape as scales:** legacy modules through the interop layer, one contract (`StarScannerModule`, events
  `ScannerBarcodeReceived` / `ScannerConnectionChange` / `ScannerError` / `ScannerDeviceFound`), typed bridge with a mock
  fallback → `IScannerAdapter` (iOS / Android / mock) → `ScannerService` (never throws) → hooks. ESLint restricts
  `src/native/Scanner*` to `src/services/scanners`.
- **Different discovery flows, one API:** iOS pairs by the scanner reading an on-screen code (`pairingMode: 'barcode'`,
  `startDiscovery` = a 60 s pairing window resolving with the scanner that connected). Android enumerates Star USB
  devices (`pairingMode: 'list'`). The UI branches on `pairingMode` only.
- **App-wide connection, one active scanner:** the scanner is held app-wide,
  so `ScannerProvider` at the root owns the service, auto-connects the saved scanner after hydration, and stops pairing
  scans in the background. (The `bluetooth-central` background mode had to be declared anyway: StarSCAN's own
  `CBCentralManager` uses state restoration, which iOS rejects without it.) Native modules remember the wanted scanner and re-adopt it
  when the SDK reconnects (iOS) or the device is re-plugged (Android).
- **Scanner Output = scan log:** after the first hardware test the demo became one text box with each scan on a new line
  (Swift parity). Scanning a part number in the Catalog was dropped — trade-show units carry S/N barcodes, not part
  numbers. The focus-aware routing layer (`useScannerField`, `useScannerFocusRegistry`) stays available but unused.
- **iOS Disconnect is soft:** `clearConnect` erases the SDK's pairing (the user would re-scan the pairing code), which
  contradicts "Disconnect keeps the pairing", so Disconnect only stops delivering scans.
- **SDK packaging:** iOS framework is device-only, linked with `[sdk=iphoneos*]` build settings and stubbed on the
  simulator. Android SDK is vendored as source modules with minimal, marked patches (explicit PendingIntent — the
  original crashes on Android 14 with targetSdk 34+; open only the chosen device; timer leak) plus a
  `ContextWrapper` that removes receivers the SDK leaks when an open fails.
- **Deferred:** AIM symbology prefix, HID-keyboard scanners. (BSH-20B added in 2.4 on iOS; Android USB unconfirmed.)

### 16. Stations (v2.2): a held printer connection as the hub
- **Model:** a station references trade-show items (printer required; drawer and scanner optional) and is persisted
  next to them (schema v3). Items are **instances**: a product can appear many times (first copy keeps the product id
  for older saved lists, later copies are `<productId>#N`), each with its own pairing. A station owns its members —
  catalog picks create new items on Save, a standalone row can be moved in, and members dropped from a slot or a
  deleted station are removed. Items stay the single source of list order; station members are kept contiguous and the
  list is derived as entries (rows + station cards), so drag/Edit reorder both.
- **Held connection:** `PrinterService.openSession` keeps one `StarPrinter` open with the drawer, printer and
  input-device delegates attached before `open()`. While a session exists, `withPrinter` runs every job on it (checked
  inside the per-printer lock, so a queued job can't open a second connection). Sessions carry an id so a superseded
  opener closes only its own session; a communication error on a job or a delegate tears the session down once and
  reports it. Printers outside stations keep the short-lived model (decision 4).
- **Manager:** `StationConnectionManager` mirrors `ScaleConnectionManager` (generations, 2/4/8 s reconnect,
  `useSyncExternalStore` snapshots). It buffers input-device bytes into scans (CR/LF or a 150 ms pause, signed or
  unsigned bytes) and hands them to `ScannerService.emitExternalScan`, so Scanner Output is unchanged.
- **Why grouping instead of per-row links:** the printer connection must be held for drawer state and scanner input,
  so one Connect/Disconnect per station is clearer than several rows each implying their own connection.
- **Capabilities** are tables in `utils/stations.ts` (DK-port printers, input-device printers, mPOP built-in drawer),
  resolved from the paired model or, before pairing, every model the catalog item maps to.

### 17. Second cash drawer (v2.3): channel 2 on the same DK port
- **Model:** `Station.drawer2ItemId` next to `drawerItemId` (channel 1), each optional and independent so a slot
  matches how its drawer is cabled (dual-drawer Y cable). Persist schema v4; `merge` fills `null` for older stations
  and still lets each product belong to one slot only. `stationMemberIds` includes it, so list grouping, delete,
  "already paired" and removal work unchanged.
- **Capability:** every DK-port printer drives channels 1 and 2 (confirmed by Star, including mC-Label2/3), so the
  channel 2 slot follows the existing DK-port table; mPOP / mobile / kiosk have none.
- **Opening:** the card passes the line's channel to `openStationDrawer` → `PrinterService.openDrawer(channel)` →
  `Drawer.OpenParameter.setChannel(No1 | No2)` over the held connection.
- **State:** channel 1 keeps using `onOpenCloseSignalSwitched` (the drawer sensor every DK printer reports). Channel 2
  comes only from `DrawerDelegate.onStatusChanged` / the open-time `StarPrinterStatusDetail.drawer2OpenCloseSignal`,
  which only some models report; the SDK hands the native plain object to JS, so `mapDrawerDetail` reads the keys
  defensively and treats non-booleans as "not reported". Without it the card shows no channel 2 state rather than a
  guess.

### 18. mC-Connect Drawer (v2.3): a held link per row, ports from the detailed drawer status
- **Catalog / kind:** listed under Cash Drawers, but `deriveDeviceKind` gives it its own kind (`drawerController`) so
  it never passes as a DK-port drawer (station slots, CD5 rules) and gets its own row presentation. It pairs through
  the printer search (all interfaces) with `connectDrawer` (open/close, no print); the model id is the SDK's
  `mC_Connect_Drawer`.
- **Connection:** a second `StationConnectionManager` instance (`drawerControllerConnections`) keyed by item id, so it
  reuses the held session, generations and 2/4/8 s reconnect. Auto-connect is persisted per item
  (`drawerAutoConnect`: on when paired or connected, off after Disconnect).
- **Ports:** `StationLinkState.drawerPorts` (channels 1–4: connected + open) merges every reported value from the
  open-time status, `DrawerDelegate.onStatusChanged` and an optional status poll (`statusPollMs`, 3 s for
  controllers) — the poll guarantees hot-plugged drawers show up even if the device sends no event. Unreported values
  keep their last value; if no port reports "connected" the row lists all four rather than none.
- **Opening:** `PrinterService.openDrawer(channel)` with `Drawer.Channel.No1…No4`; `DrawerChannel` is now `1 | 2 | 3 | 4`.

### 19. POS Shop (v2.5): a separate station and pure checkout logic
- **Separate station:** POS has its own persisted store (`posStore`, key `pos-shop`) and its own
  `StationConnectionManager` link (`POS_LINK` in `posConnections`, plus `posDrawerConnections` for an mC-Connect
  Drawer with a 3 s status poll). Trade Show stations are untouched; a printer can belong to both, but only one mode
  holds it at a time (POS connects when POS Shop opens and disconnects when it closes).
- **Money in integer cents;** tax is rounded once on the subtotal. Cart, totals, quick tenders, barcodes and the
  station rules (`utils/pos.ts`, `utils/posStation.ts`) are pure and unit-tested; screens only render them.
- **Receipts** are `ReceiptDocument` templates (`posReceipt.ts`) printed through `PrinterService.printDocument`, so
  every paper width and the graphic-only raster path work as for the sample receipts. The receipt never opens the
  drawer itself (`openDrawer: false`); a cash sale opens the configured drawer/channel afterwards, so the same code
  serves the DK port and the mC-Connect Drawer.
- **Barcodes:** in-store EAN-13s (prefix 200, restricted circulation) so they never collide with real products; scans
  are matched after stripping AIM prefixes and non-digits. Code 128 is encoded in the app (`utils/code128.ts`) for the
  on-screen sheet and for graphic-only printers.
- **Payments are simulated:** no card data is read or stored; the approval is generated in the app and every receipt
  says no payment was taken.

## Consequences
- Hardware behaviour must be validated on devices (README section 6). Automated tests cover logic, the service
  with a fake SDK, and screen rendering.
- Scales (v2) plugged in as new services and hooks without touching the printer layer; the BLE scanner (HID mode)
  can follow the same pattern.
- The scale native code can only be compiled in Xcode / Android Studio; CI should add an iOS and an Android build job.
- Known SDK limitation: discovered `StarPrinter` objects register native event listeners that are only released
  by `dispose()`. Over very long sessions with many discoveries, memory grows slightly; this can be revisited if
  Star exposes a lighter discovery result type.
- On Android, denying Bluetooth permission fails the whole discovery, including LAN and USB, so users get an
  explicit message instead of a silently partial search.
