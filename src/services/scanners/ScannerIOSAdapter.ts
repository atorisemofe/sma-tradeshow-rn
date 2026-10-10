import type { ScannerNativeModule } from '../../native/ScannerNativeModule';
import { ScannerAdapterBase } from './ScannerAdapterBase';
import { ScannerAdapterError, scannerError } from './scannerErrors';

/**
 * iOS (StarSCAN.framework 1.0.1, BLE only — BSH-20B, BSH-32B):
 * - No device list: pairing happens when the scanner reads the pairing barcode shown on screen, so
 *   discovery is a pairing window that resolves with the scanner that connected.
 * - The SDK reconnects known scanners by itself; the native module reports CONNECTING / CONNECTED.
 * - Bluetooth authorisation is checked here so the UI can show the explanation screen.
 */
export class ScannerIOSAdapter extends ScannerAdapterBase {
  readonly platform = 'ios' as const;
  readonly pairingMode = 'barcode' as const;
  protected readonly discoveryTimeoutMs = 60_000;

  constructor(native: ScannerNativeModule) {
    super(native);
  }

  protected override async beforeDiscovery(): Promise<void> {
    switch (await this.getBluetoothState()) {
      case 'poweredOff':
        throw new ScannerAdapterError(scannerError('BLUETOOTH_OFF', 'Bluetooth is off'));
      case 'unauthorized':
        throw new ScannerAdapterError(
          scannerError('BLUETOOTH_UNAUTHORIZED', 'Bluetooth access denied'),
        );
      case 'unsupported':
        throw new ScannerAdapterError(
          scannerError('BLUETOOTH_UNSUPPORTED', 'Bluetooth LE unsupported'),
        );
      default:
        return;
    }
  }
}
