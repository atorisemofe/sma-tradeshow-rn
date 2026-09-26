import { strings } from '../i18n/strings';
import type { ScannerError } from '../types/scanner';

/** User-facing message for a scanner error. */
export function getScannerErrorMessage(error: Pick<ScannerError, 'code'>): string {
  return strings.scannerErrors[error.code];
}
