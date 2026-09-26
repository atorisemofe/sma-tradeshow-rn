# StarSCAN Android SDK (vendored)

- Source: Star's `StarSCANForAndroid_V1.0.2` package (`smsdk` reports **V1.0.3**) and its `serial-port` module.
- Gradle files and manifests were rewritten for this app's build, and the obsolete `mips`, `mips64` and `armeabi`
  binaries of `libserial_port.so` were left out.
- Java sources are unmodified **except three small fixes marked `[SMA patch]`** (`grep -rn "SMA patch" smsdk`):
  1. `SMUSBStream.openCtx`: the USB-permission PendingIntent uses an explicit intent (`setPackage`). The original
     implicit + `FLAG_MUTABLE` intent throws `IllegalArgumentException` on Android 14+ for apps targeting API 34+, and
     it is built on every open, even when permission is already granted.
  2. `SMUSBStream.setTargetDevice` + `SMDevice.sm_OpenDevice(context, usbDevice, listener)`: open only the chosen
     device instead of the first Star device with a matching PID class (an MG-S scale or mPOP could be grabbed).
  3. `SMUsbPos` / `SMUsbCdc` / `SMUsbComposite.close`: cancel the packet-reassembly `Timer` (a thread leaked per open).
- Used only by `app/src/main/java/.../scanner/ScannerModule.java`.
- Also worked around in `ScannerModule.java` (no SDK change): the module requests USB permission itself before
  opening, and passes the SDK a `ContextWrapper` that removes the broadcast receiver the SDK leaks when an open fails.
- Updating: replace `smsdk/src/main/java` and `serial-port/src/main/java` with the new release, keep these build files,
  and re-apply the `[SMA patch]` changes if the new release still needs them.
- Manual: `Instructions for StarSCAN.pdf`.
