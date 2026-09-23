/**
 * Scale domain types (StarMgsIO). Values use the Android SDK's UPPER_SNAKE enum names on BOTH platforms —
 * the native modules normalise iOS enums to these strings (see docs/phase3b0-scale-sdk-analysis.md).
 */

/** Interface a scale is reached through. iOS: BLE only. Android: BLE, or USB for MG-S. */
export type ScaleInterface = 'bluetoothLE' | 'usb';

/** Scale family reported by the SDK (`STARScaleType_ENUM` / `ScaleType`). */
export type ScaleType = 'MGS' | 'MGTS' | 'UNKNOWN';

export type ScaleUnit =
  | 'INVALID'
  | 'MG'
  | 'G'
  | 'KG'
  | 'CT'
  | 'MOM'
  | 'OZ'
  | 'LB'
  | 'OZT'
  | 'DWT'
  | 'GN'
  | 'TLH'
  | 'TLS'
  | 'TLT'
  | 'TO'
  | 'MSG'
  | 'BAT'
  | 'PCS'
  | 'PERCENT'
  | 'COEFFICIENT';

export type ScaleStatus = 'STABLE' | 'UNSTABLE' | 'ERROR' | 'INVALID';

export type ScaleDataType =
  | 'INVALID'
  | 'NET_NOT_TARED'
  | 'NET'
  | 'TARE'
  | 'PRESET_TARE'
  | 'TOTAL'
  | 'UNIT'
  | 'GROSS';

/** MG-S only; `null` for MG-T (iOS `proper` is normalised to `OK`). */
export type ScaleComparator = 'SHORTAGE' | 'OK' | 'OVER';

export type BluetoothState =
  | 'poweredOn'
  | 'poweredOff'
  | 'unauthorized'
  | 'unsupported'
  | 'unknown';

/** Everything needed to reconnect to a scale later. Persisted with the trade-show item. */
export interface ScaleDescriptor {
  /** iOS: CoreBluetooth peripheral UUID (differs per iPad). Android: BLE MAC or USB identifier. */
  id: string;
  name: string;
  interfaceType: ScaleInterface;
  scaleType: ScaleType;
}

/** One weight reading (`STARScaleData` / `ScaleData`). */
export interface ScaleReading {
  id: string;
  value: number;
  decimals: number;
  unit: ScaleUnit;
  status: ScaleStatus;
  isStable: boolean;
  dataType: ScaleDataType;
  comparator: ScaleComparator | null;
  raw: string;
  /** Milliseconds since epoch, stamped by the native module. */
  timestamp: number;
}

/**
 * Error codes. 100–110/200 come from the SDKs (same numbers on iOS and Android); the rest are
 * produced by the native module or the service.
 */
export type ScaleErrorCode =
  | 'NOT_AVAILABLE'
  | 'ALREADY_CONNECTED'
  | 'NOT_CONNECTED'
  | 'REQUEST_REJECTED'
  | 'UNEXPECTED_DISCONNECTION'
  | 'TIMEOUT'
  | 'NOT_SUPPORTED'
  | 'PERMISSION_DENIED'
  | 'NOW_CONNECTING'
  | 'READ_WRITE_ERROR'
  | 'ALREADY_EXECUTING'
  | 'UNEXPECTED'
  | 'BLUETOOTH_OFF'
  | 'UNKNOWN_SCALE'
  | 'UNSUPPORTED_PLATFORM';

export type ScaleOperation = 'discover' | 'connect' | 'disconnect' | 'read' | 'zero';

/** Shape of every scale error, identical on both platforms. */
export interface ScaleError {
  code: ScaleErrorCode;
  /** Developer detail (from the SDK / native module). User-facing text comes from `strings.scaleErrors`. */
  message: string;
  recoverable: boolean;
  operation: ScaleOperation;
  nativeCode?: number;
  id?: string;
}

export type ScaleResult<T> = { ok: true; value: T } | { ok: false; error: ScaleError };

export type ScaleDisconnectReason = 'requested' | 'lost' | 'error';

/**
 * App-level state of a held scale connection (see `ScaleConnectionManager`).
 * - `idle`: not managed · `connecting`: first attempt · `reconnecting`: retrying after a drop
 * - `disconnected`: stopped (user tapped Disconnect, or retries ran out) · `failed`: first attempt failed
 */
export type ScaleLinkStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'failed';

export interface ScaleLinkState {
  status: ScaleLinkStatus;
  /** Latest reading while connected; `null` before the first reading or after disconnecting. */
  reading: ScaleReading | null;
  /** Why the link is `failed` / `disconnected` / `reconnecting`, when known. */
  error: ScaleError | null;
}
