import type { ScaleError, ScaleErrorCode, ScaleOperation } from '../../types/scale';

/**
 * One error table for both platforms. StarMgsIO uses the same numbers on iOS (`STARErrorCode`) and
 * Android (`Scale.CONNECT_*` / `DISCONNECT_*` / `UPDATE_SETTING_*`) for 100–106 and 200; Android adds
 * 107–110. The native modules already send the string code; this module validates it and fills gaps.
 */

/** SDK numeric code → string code (mirrors the native tables; used when only a number is known). */
export const NATIVE_CODE_MAP: Readonly<Record<number, ScaleErrorCode>> = {
  100: 'NOT_AVAILABLE',
  101: 'ALREADY_CONNECTED',
  102: 'NOT_CONNECTED',
  103: 'REQUEST_REJECTED',
  104: 'UNEXPECTED_DISCONNECTION',
  105: 'TIMEOUT',
  106: 'NOT_SUPPORTED',
  107: 'PERMISSION_DENIED',
  108: 'NOW_CONNECTING',
  109: 'READ_WRITE_ERROR',
  110: 'ALREADY_EXECUTING',
  200: 'UNEXPECTED',
};

/** Whether retrying the same action can succeed without the user changing anything else. */
const RECOVERABLE: Readonly<Record<ScaleErrorCode, boolean>> = {
  NOT_AVAILABLE: false,
  ALREADY_CONNECTED: true,
  NOT_CONNECTED: false,
  REQUEST_REJECTED: true,
  UNEXPECTED_DISCONNECTION: true,
  TIMEOUT: true,
  NOT_SUPPORTED: false,
  PERMISSION_DENIED: false,
  NOW_CONNECTING: true,
  READ_WRITE_ERROR: true,
  ALREADY_EXECUTING: true,
  UNEXPECTED: false,
  BLUETOOTH_OFF: true,
  UNKNOWN_SCALE: false,
  UNSUPPORTED_PLATFORM: false,
};

const KNOWN_CODES = new Set<string>(Object.keys(RECOVERABLE));

export function isScaleErrorCode(value: unknown): value is ScaleErrorCode {
  return typeof value === 'string' && KNOWN_CODES.has(value);
}

export function isRecoverable(code: ScaleErrorCode): boolean {
  return RECOVERABLE[code];
}

/** Builds a `ScaleError` produced on the JS side. */
export function scaleError(
  code: ScaleErrorCode,
  operation: ScaleOperation,
  message: string,
  id?: string,
): ScaleError {
  return { code, operation, message, recoverable: RECOVERABLE[code], ...(id ? { id } : {}) };
}

function readRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

/**
 * Normalises anything native code can produce — a promise rejection (`{ code, message, userInfo }`)
 * or an error event payload (`{ code, message, recoverable, nativeCode }`) — into a `ScaleError`.
 */
export function toScaleError(raw: unknown, operation: ScaleOperation, id?: string): ScaleError {
  const record = readRecord(raw);
  const userInfo = readRecord(record.userInfo);
  const nativeCodeValue = record.nativeCode ?? userInfo.nativeCode;
  const nativeCode = typeof nativeCodeValue === 'number' ? nativeCodeValue : undefined;

  let code: ScaleErrorCode = 'UNEXPECTED';
  if (isScaleErrorCode(record.code)) {
    code = record.code;
  } else if (nativeCode !== undefined && NATIVE_CODE_MAP[nativeCode]) {
    code = NATIVE_CODE_MAP[nativeCode] ?? 'UNEXPECTED';
  }

  const message =
    typeof record.message === 'string' && record.message.length > 0
      ? record.message
      : raw instanceof Error
      ? raw.message
      : String(raw);
  const errorId = typeof record.id === 'string' ? record.id : id;

  return {
    code,
    operation,
    message,
    recoverable: RECOVERABLE[code],
    ...(nativeCode !== undefined ? { nativeCode } : {}),
    ...(errorId ? { id: errorId } : {}),
  };
}
