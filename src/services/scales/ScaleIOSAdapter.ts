import type { ScaleNativeModule } from '../../native/ScaleNativeModule';
import type { ScaleDescriptor, ScaleResult } from '../../types/scale';
import { ScaleAdapterBase } from './ScaleAdapterBase';
import { scaleError } from './scaleErrors';

/**
 * iOS quirks (StarMgsIO iOS 1.5.3):
 * - BLE only: every scale is `bluetoothLE`; there is no USB and no output-condition API.
 * - The SDK doesn't report Bluetooth power/authorisation, so the native module owns a
 *   `CBCentralManager`; we check it here to fail fast with a clear error instead of an empty scan.
 * - Identifiers are CoreBluetooth UUIDs, unique per iPad (a scale paired on one iPad must be
 *   searched again on another).
 */
export class ScaleIOSAdapter extends ScaleAdapterBase {
  readonly platform = 'ios' as const;

  constructor(native: ScaleNativeModule) {
    super(native);
  }

  isSupported(): boolean {
    return true;
  }

  protected async beforeDiscovery(): Promise<ScaleResult<void>> {
    return this.requireBluetooth('discover');
  }

  protected async beforeConnect(scale: ScaleDescriptor): Promise<ScaleResult<void>> {
    if (scale.interfaceType !== 'bluetoothLE') {
      return {
        ok: false,
        error: scaleError('NOT_SUPPORTED', 'connect', 'iOS scales connect over BLE only', scale.id),
      };
    }
    return this.requireBluetooth('connect', scale.id);
  }

  private async requireBluetooth(
    operation: 'discover' | 'connect',
    id?: string,
  ): Promise<ScaleResult<void>> {
    const state = await this.getBluetoothState();
    switch (state) {
      case 'poweredOn':
      case 'unknown': // Not determined yet — the native module waits for power-on before scanning.
        return { ok: true, value: undefined };
      case 'unauthorized':
        return {
          ok: false,
          error: scaleError('PERMISSION_DENIED', operation, 'Bluetooth access denied', id),
        };
      case 'unsupported':
        return {
          ok: false,
          error: scaleError('NOT_AVAILABLE', operation, 'Bluetooth LE unavailable', id),
        };
      case 'poweredOff':
        return {
          ok: false,
          error: scaleError('BLUETOOTH_OFF', operation, 'Bluetooth is off', id),
        };
    }
  }
}
