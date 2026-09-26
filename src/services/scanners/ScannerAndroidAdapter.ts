import type { ScannerNativeModule } from '../../native/ScannerNativeModule';
import { ScannerAdapterBase } from './ScannerAdapterBase';

/**
 * Android (StarSCAN smsdk V1.0.3, USB — any Star USB scanner, incl. the BSH-32B cradle):
 * - Discovery = enumerate plugged-in Star USB scanners (instant).
 * - The native module requests USB permission before opening (the SDK's own request crashes on
 *   Android 14+) and emits `USB_PERMISSION_DENIED` when the user declines.
 * - Unplug → CONNECTING until the same scanner is plugged in again, then it reopens automatically.
 * - Bluetooth is not involved.
 */
export class ScannerAndroidAdapter extends ScannerAdapterBase {
  readonly platform = 'android' as const;
  readonly pairingMode = 'list' as const;
  protected readonly discoveryTimeoutMs = 1_500;

  constructor(native: ScannerNativeModule) {
    super(native);
  }
}
