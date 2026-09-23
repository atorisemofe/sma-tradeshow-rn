import { strings } from '../i18n/strings';
import type { PrinterError } from '../types/printer';

/**
 * Builds the user-facing message for a printer error, adding the concrete problem
 * (cover open, paper empty) when the printer reported its status.
 */
export function getPrinterErrorMessage(error: PrinterError): string {
  const base = strings.errors[error.code];
  const status = error.status;
  if (!status) {
    return base;
  }
  const problems: string[] = [];
  if (status.coverOpen) {
    problems.push(strings.printerProblems.coverOpen);
  }
  if (status.paperEmpty) {
    problems.push(strings.printerProblems.paperEmpty);
  }
  return problems.length > 0 ? `${base}\n\n${problems.join('\n')}` : base;
}
