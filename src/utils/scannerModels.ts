import { strings } from '../i18n/strings';

/**
 * Which catalog scanners the app can connect to, per platform (StarSCAN SDKs).
 * - iOS SDK: Bluetooth LE only → BSH-32B (BSH-20B to be added to the catalog).
 * - Android SDK: any Star USB scanner → every scanner in the catalog, including the BSH-32B through its
 *   USB cradle. Scanner rows only ever reach these helpers, so no model list is needed on Android.
 */
const IOS_CONNECTABLE: readonly string[] = ['BSH-32B Wireless 1D/2D Bluetooth Barcode Scanner'];

/** True when this catalog scanner can be connected on `platform`. */
export function supportsScannerConnection(catalogItem: string, platform: string): boolean {
  if (platform === 'android') {
    return true;
  }
  return platform === 'ios' && IOS_CONNECTABLE.includes(catalogItem);
}

/** Note for a scanner row that can't connect here (iPad: USB-only models). `null` when it can. */
export function scannerPlatformNote(catalogItem: string, platform: string): string | null {
  return supportsScannerConnection(catalogItem, platform) ? null : strings.tradeShow.scannerOnAndroid;
}
