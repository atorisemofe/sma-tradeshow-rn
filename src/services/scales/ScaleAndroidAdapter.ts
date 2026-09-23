import { Platform } from 'react-native';
import type { ScaleNativeModule } from '../../native/ScaleNativeModule';
import type { ScaleDescriptor, ScaleResult } from '../../types/scale';
import { ensureDevicePermissions } from '../permissions';
import { ScaleAdapterBase } from './ScaleAdapterBase';
import { scaleError } from './scaleErrors';

/** StarMgsIO Android supports Android 9 (API 28) and later; the app itself runs on Android 8. */
export const ANDROID_MIN_SCALE_API = 28;

/**
 * Android quirks (StarMgsIO Android 1.5.1):
 * - BLE and USB (USB: MG-S only). With Bluetooth off the native module still scans USB, so
 *   Bluetooth state is not a hard requirement here.
 * - Runtime "Nearby devices" (Android 12+) or location (Android 9–11) permission for BLE.
 * - USB connections use 1200 baud (the SDK sample's value) — set in the native module.
 */
export class ScaleAndroidAdapter extends ScaleAdapterBase {
  readonly platform = 'android' as const;

  constructor(
    native: ScaleNativeModule,
    private readonly apiLevel: () => number = () => Number(Platform.Version),
  ) {
    super(native);
  }

  isSupported(): boolean {
    return this.apiLevel() >= ANDROID_MIN_SCALE_API;
  }

  protected async beforeDiscovery(): Promise<ScaleResult<void>> {
    return this.requireBlePermission('discover');
  }

  protected async beforeConnect(scale: ScaleDescriptor): Promise<ScaleResult<void>> {
    if (scale.interfaceType === 'usb' && scale.scaleType === 'MGTS') {
      return {
        ok: false,
        error: scaleError('NOT_SUPPORTED', 'connect', 'MG-T scales do not support USB', scale.id),
      };
    }
    return scale.interfaceType === 'bluetoothLE'
      ? this.requireBlePermission('connect', scale.id)
      : { ok: true, value: undefined };
  }

  private async requireBlePermission(
    operation: 'discover' | 'connect',
    id?: string,
  ): Promise<ScaleResult<void>> {
    if (await ensureDevicePermissions(['bluetoothLE'])) {
      return { ok: true, value: undefined };
    }
    // Discovery can still find USB scales without Bluetooth permission.
    if (operation === 'discover') {
      return { ok: true, value: undefined };
    }
    return {
      ok: false,
      error: scaleError('PERMISSION_DENIED', operation, 'Nearby devices permission denied', id),
    };
  }
}
