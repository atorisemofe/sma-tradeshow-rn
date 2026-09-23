# Changelog

All notable changes to the Star Marketing trade-show app. Versions follow [SemVer](https://semver.org/);
the same version is set in `package.json`, `android/app/build.gradle` (`versionName`) and the Xcode project
(`MARKETING_VERSION`).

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
