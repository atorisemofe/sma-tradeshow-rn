import { PermissionsAndroid, Platform, type Permission } from 'react-native';
import type { PrinterInterface } from '../types/printer';

/** Android 12 (API 31) introduced the runtime "Nearby devices" Bluetooth permissions. */
const ANDROID_12 = 31;

function requiredAndroidPermissions(interfaces: readonly PrinterInterface[]): Permission[] {
  if (Platform.OS !== 'android') {
    return [];
  }
  if (Number(Platform.Version) < ANDROID_12) {
    // Android 8–11: BLE scanning requires location permission (see SDK discovery sample).
    return interfaces.includes('bluetoothLE')
      ? [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION]
      : [];
  }
  const permissions = new Set<Permission>();
  if (interfaces.includes('bluetooth') || interfaces.includes('bluetoothLE')) {
    permissions.add(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT);
  }
  if (interfaces.includes('bluetoothLE')) {
    permissions.add(PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN);
  }
  return [...permissions];
}

/**
 * Ensures the runtime permissions needed to discover/connect over the given interfaces.
 * iOS permissions are requested by the system automatically on first Bluetooth / local-network use.
 *
 * @returns `true` when every required permission is granted (or none is required).
 */
export async function ensurePrinterPermissions(
  interfaces: readonly PrinterInterface[],
): Promise<boolean> {
  const permissions = requiredAndroidPermissions(interfaces);
  if (permissions.length === 0) {
    return true;
  }
  const results = await PermissionsAndroid.requestMultiple(permissions);
  return permissions.every(
    permission => results[permission] === PermissionsAndroid.RESULTS.GRANTED,
  );
}

/**
 * Same as `ensurePrinterPermissions`, for any Star device (printers, StarMgsIO scales).
 * Scales use `bluetoothLE`.
 */
export const ensureDevicePermissions = ensurePrinterPermissions;
