/**
 * Barcode scanner domain types (StarSCAN). Shared by both native modules, the adapters and the UI.
 * See docs/phase3c0-scanner-sdk-analysis.md.
 */

/** iOS talks to BSH-20B / BSH-32B over BLE; Android talks to any Star USB scanner. */
export type ScannerConnectionType = 'BLE' | 'USB';

/** A scanner the app can connect to (persisted on the trade-show item it is paired with). */
export interface ScannerDevice {
  /** iOS: CoreBluetooth peripheral UUID. Android: `usb:<vendorId>:<productId>` (stable across re-plugs). */
  id: string;
  name: string;
  connectionType: ScannerConnectionType;
}

/** One scan. `symbology` is "UNKNOWN" until AIM code-ID prefixes are enabled (planned). */
export interface ScanResult {
  data: string;
  symbology: string;
  /** Milliseconds since epoch. */
  timestamp: number;
}

/** Connection status of the active scanner (same values on both platforms). */
export const ConnectionStatus = {
  DISCONNECTED: 'DISCONNECTED',
  /** Pairing (iOS: showing the pairing barcode) or looking for USB scanners. */
  SCANNING: 'SCANNING',
  /** Connecting, or reconnecting after the scanner dropped / was unplugged. */
  CONNECTING: 'CONNECTING',
  CONNECTED: 'CONNECTED',
  ERROR: 'ERROR',
} as const;

export type ConnectionStatus = (typeof ConnectionStatus)[keyof typeof ConnectionStatus];

export type ScannerErrorCode =
  | 'BLUETOOTH_OFF'
  | 'BLUETOOTH_UNAUTHORIZED'
  | 'BLUETOOTH_UNSUPPORTED'
  | 'USB_PERMISSION_DENIED'
  | 'USB_DEVICE_NOT_FOUND'
  | 'OPEN_FAILED'
  | 'CONNECTION_LOST'
  | 'PAIRING_TIMEOUT'
  | 'NOT_AVAILABLE'
  | 'UNEXPECTED';

/** Same `{ code, message, recoverable }` shape on both platforms. */
export interface ScannerError {
  code: ScannerErrorCode;
  /** Developer detail. User-facing text comes from `strings.scannerErrors`. */
  message: string;
  recoverable: boolean;
}

export type ScannerResult<T> = { ok: true; value: T } | { ok: false; error: ScannerError };

/** How a platform pairs scanners: iOS shows a barcode to scan; Android lists plugged-in USB scanners. */
export type ScannerPairingMode = 'barcode' | 'list';

/** Pairing barcode styles offered by the iOS SDK. */
export type PairingCodeType = 'dataMatrix' | 'code128';

export type ScannerBluetoothState =
  | 'poweredOn'
  | 'poweredOff'
  | 'unauthorized'
  | 'unsupported'
  | 'unknown'
  /** Android (USB only): Bluetooth is irrelevant. */
  | 'notRequired';
