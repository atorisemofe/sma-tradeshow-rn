import type { ScannerError, ScannerErrorCode } from '../../types/scanner';

/** Whether retrying (after the user fixes the obvious cause) can succeed. Mirrors both native tables. */
const RECOVERABLE: Readonly<Record<ScannerErrorCode, boolean>> = {
  BLUETOOTH_OFF: true,
  BLUETOOTH_UNAUTHORIZED: false,
  BLUETOOTH_UNSUPPORTED: false,
  USB_PERMISSION_DENIED: true,
  USB_DEVICE_NOT_FOUND: true,
  OPEN_FAILED: true,
  CONNECTION_LOST: true,
  PAIRING_TIMEOUT: true,
  NOT_AVAILABLE: false,
  UNEXPECTED: false,
};

const KNOWN = new Set<string>(Object.keys(RECOVERABLE));

export function isScannerErrorCode(value: unknown): value is ScannerErrorCode {
  return typeof value === 'string' && KNOWN.has(value);
}

export function scannerError(code: ScannerErrorCode, message: string): ScannerError {
  return { code, message, recoverable: RECOVERABLE[code] };
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

/** Normalises a native rejection (`{code, message, userInfo}`) or error event payload. */
export function toScannerError(raw: unknown): ScannerError {
  const value = record(raw);
  const userInfo = record(value.userInfo);
  const candidate = isScannerErrorCode(value.code) ? value.code : userInfo.code;
  const code: ScannerErrorCode = isScannerErrorCode(candidate) ? candidate : 'UNEXPECTED';
  const message =
    typeof value.message === 'string' && value.message.length > 0
      ? value.message
      : raw instanceof Error
        ? raw.message
        : String(raw);
  return { code, message, recoverable: RECOVERABLE[code] };
}

/** Thrown by adapters (the brief's interface uses Promise<void>); ScannerService converts to results. */
export class ScannerAdapterError extends Error {
  constructor(readonly error: ScannerError) {
    super(error.message);
    this.name = 'ScannerAdapterError';
  }
}
