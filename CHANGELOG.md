# Changelog

All notable changes to the Star Marketing trade-show app. Versions follow [SemVer](https://semver.org/);
the same version is set in `package.json`, `android/app/build.gradle` (`versionName`) and the Xcode project
(`MARKETING_VERSION`).

## Unreleased

### Changed
- POS Shop sells only shop items now: the Star Products category is gone. Three categories remain — Coffee &
  Drinks, Food & Snacks, Retail Shop — with 24 products (new: Espresso, Iced Tea, Sesame Bagel, Breakfast Sandwich,
  Baseball Cap, Coffee Mug), each with its own flat illustration instead of a lettered tile.
- New POS Shop icon on Home, in the same isometric blue style as Catalog and Tradeshow
  (`scripts/pos-art/home-icon.py`).
- Product barcodes are renumbered (print a new barcode sheet). Star items left in a saved cart are dropped.

## 2.5.0 — 2026-12-10

### Added
- **POS Shop**, a third mode from Home: a demo retail checkout. Products in four categories (Star Products, Coffee &
  Drinks, Food & Snacks, Retail Shop) with search; tap or scan to add to the cart; pay by **Cash** (quick amounts,
  change due) or **Credit** (simulated card approval). The receipt prints after payment; **cash always opens the cash
  drawer, credit never does**. Void, No Sale (open drawer) and Reprint last receipt.
- **POS Settings**: store name, receipt header, tax rate (6.625 % default), currency; a separate POS station with a
  receipt printer, a cash drawer (printer DK port channel 1/2, or an mC-Connect Drawer channel 1–4) and a scanner
  (via the printer, or Direct). Status, Connect / Disconnect, Test Print, Open Drawer.
- **Barcodes** screen and printable barcode sheet: each product has an in-store EAN-13 to scan into the cart.
  Receipts end with a Code 128 barcode of the transaction number.

### Changed
- Graphic-only printers (TSP100III series) now print Code 128 barcodes as images (drawn in the app) instead of
  skipping them — this also affects the Trade Show sample receipts. QR codes are still skipped on these printers.
- Home shows three tiles (Catalog, Tradeshow, POS Shop).

## 2.4.0 — 2026-09-29

### Added
- **BSH-20B** wireless Bluetooth 1D/2D scanner in the Scanners catalog (BSH-20B BLK 37950940, BSH-20B WHT 37950950;
  photo, features). In Trade Show it connects on iPad over Bluetooth LE like the BSH-32B (StarSCAN iOS SDK: BSH-20B and
  BSH-32B), with the same BLE-mode + pairing-code steps, Scanner Output and station Direct mode. Android treats it like
  the other scanners (USB); connecting over its USB charging cable is still to be confirmed on hardware.

### Changed
- iOS bundle ID is now `com.starmicronics.tradeshowsoftware-reactnative` (the `-oreo` ID belongs to another Apple
  developer team, so it can't be used for TestFlight). Android's application ID is unchanged.

## 2.3.0 — 2026-09-26

### Added
- **Second cash drawer in a station**: two optional drawer slots, labelled by channel — **Cash drawer · Channel 1**
  and **Cash drawer · Channel 2** (same DK port, dual-drawer Y cable). Each is filled independently; the card shows a
  line and an **Open Drawer** button per drawer, and channel 2 opens with the StarXpand drawer channel No.2 command.
- Channel 2 shows Open / Closed when the printer reports detailed drawer status (`DrawerDelegate.onStatusChanged`);
  otherwise its line shows just the channel and Open Drawer still works. Channel 1 keeps following the drawer sensor.
- Offered on every DK-port printer (mC-Print2/3, mC-Label2/3, TSP100 family, TSP650II, TSP700II, TSP800II, SP700,
  TUP500). mPOP (built-in drawer), mobile printers and kiosks have no second drawer.

- **mC-Connect Drawer** (MCD10UEWB, part 39700000) in the Cash Drawers catalog (photo, part numbers, features). In
  Trade Show it's its own row: **Connect** searches LAN / Bluetooth LE / USB, pairs without a test print (it can't
  print), and holds the connection (auto-reconnect 2 / 4 / 8 s, reconnects when Trade Show opens; Disconnect keeps the
  pairing). While connected the row lists each drawer plugged into it (channels 1–4) with Open / Closed and its own
  **Open Drawer**; drawers plugged in or out later appear / disappear (drawer status events plus a 3 s status poll).
  Uses react-native-star-io10's `mC_Connect_Drawer` model and drawer channels No.1–No.4.

### Changed
- Trade-show storage schema v4 (adds a station's `drawer2ItemId` and items' `drawerAutoConnect`); existing stations
  keep their drawer as channel 1.

## 2.2.0 — 2026-09-25

### Added
- **Stations**: group a printer, a cash drawer (DK port 1, or the mPOP's built-in drawer) and a scanner on one card.
  Connect holds the printer connection open: live drawer Open / Closed, **Open Drawer** without printing, and Test
  Print / Status over the held link. Auto-reconnect (2 / 4 / 8 s) and reconnect when Trade Show opens.
- **Scanner via printer**: a USB scanner plugged into an mC-Print2/3, mPOP, mC-Label2/3, TSP100IV or TSP100IV SK sends
  scans to Scanner Output (StarXpand input device), on iPad and Android. Station scanners can also connect directly.
- Station editor (name, slots, forget printer pairing, delete); **+** now offers Add Product / New Station.
- One-step station slots: **Choose** picks from the catalog (a new product for that station) or moves a standalone
  row from your list into the station. A station's products belong to it (removed with the station / when swapped).
- A product can be in the list several times — standalone rows and in any number of stations, each with its own
  pairing. Add Products shows "N in list" and always adds another. Pairing a device already used by another row or
  station asks first ("Already Paired").
- **Swipe actions** replace the Edit button: swipe right-to-left on a row or station for a red Delete (tap to delete,
  with confirmation), left-to-right on a station for Edit. Reordering stays on the ≡ drag handle.
- New stations connect as soon as their printer is paired (Pair Printer included). Test Print, Status and Open Drawer
  in a station work only while it is connected.

### Changed
- Trade-show storage schema v3 (adds `stations`); existing lists upgrade automatically.
- Removed the temporary scanner debug logging.

## 2.1.0 — 2026-09-24

### Added
- **Star barcode scanners** (StarSCAN SDK: iOS framework 1.0.1, Android smsdk V1.0.3) through app-local native modules
  (`ios/ScannerModule`, `android/.../scanner`) with identical events on both platforms. iOS: BSH-32B over Bluetooth LE,
  paired by scanning an on-screen code. Android: any Star USB scanner (BSH-20U, BSD-40U, BSH-32U, BSH-32B via its USB
  cradle), with the app handling USB permission.
- iOS pairing screen: offers a scanner already paired with the iPad (no codes); otherwise step 1 shows Star's BLE-mode
  setup code (bundled) and step 2 the SDK pairing code.
- Trade Show scanner rows: Connect (pairing), Disconnect (pairing kept) and a **Scanner Output** screen (one text box, each
  scan on a new line, like the Swift app), enabled only while connected. The scanner connection is app-wide and reconnects on start.
- **Catalog search** (typed: name, tagline, part number or model).
- Focus-aware scan routing (`useScannerField`, `ScannerProvider`), mock scanner for simulators, optional debug Scan
  button (off by default).

### Changed
- Trade-show items gain `scanner` / `scannerAutoConnect` (existing lists upgrade automatically).
- Bluetooth usage text mentions barcode scanners. Rows without connectivity say "Connectivity coming soon".
- Vendored StarSCAN Android SDK carries three small `[SMA patch]` fixes (Android 14 PendingIntent crash, open only the
  chosen device, timer-thread leak).

## 2.0.0 — 2026-09-23

### Added
- **Star MG-S / MG-T scales** (StarMgsIO SDK: iOS 1.5.3, Android 1.5.1) through app-local native modules
  (`ios/ScaleModule`, `android/.../scale`). Trade Show scale rows can pair a scale (Scales search, MG-S vs MG-T check)
  and open **Scale Output**: live weight, stable/unstable, data type, MG-S comparator, Zero, Reconnect. BLE on both
  platforms, USB for MG-S on Android. Scales need Android 9+.
- Scale connections are held for the Trade Show session: they survive closing Scale Output, auto-reconnect after a
  drop, reconnect on app start, and end on Disconnect (pairing kept), item removal / Clear, or Exit. The row's
  Scale Output button is enabled only while the scale is connected.
- Mock scale for simulators / demos (`appConfig.scale.useMock`).
- **CD5 cash drawer**: replaces the SMD2 in the catalog; on Android it can be connected over USB and opened directly
  from its Trade Show row (iOS opens it through a printer).
- Android Studio can build without Node on its PATH (`android/node-binary.gradle`).

### Fixed
- iOS: popups (loading overlay, dropdown, action sheet) failed to present in landscape (red "orientation mask" error).

### Changed
- Trade-show storage schema v2 (items gain `scale`); v1 lists are upgraded automatically.
- Bluetooth usage text now mentions printers and scales.

## 1.0.0 — 2026-09-23

- React Native rewrite of the Swift StarMicSimpleApp for iPad and Android tablets: catalog, Trade Show mode,
  printer discovery / connect / sample receipts / Device Status (react-native-star-io10 1.14.0), TSP100III text
  rasterization, mC-Label3 1"–3" media layouts.
