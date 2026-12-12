import { useCallback, useState } from 'react';
import { printerService } from '../services/printer/PrinterService';
import type { ReceiptDocument } from '../services/printer/receipts/receiptModel';
import type {
  DrawerChannel,
  PrintJob,
  PrinterDescriptor,
  PrinterError,
  PrinterResult,
  PrinterStatusSnapshot,
  ReceiptLayout,
} from '../types/printer';
import { useIsMounted } from './useIsMounted';

export type PrinterAction = 'connect' | 'print' | 'drawer';

export interface UsePrinterResult {
  /** The action currently running, or `null` when idle. */
  busyAction: PrinterAction | null;
  /** Error from the most recent action; cleared when a new action starts. */
  error: PrinterError | null;
  clearError: () => void;
  /** Verifies the printer (and prints the "Success!" receipt unless disabled). */
  connect: (
    descriptor: PrinterDescriptor,
    options?: { printConfirmation?: boolean },
  ) => Promise<PrinterResult<PrinterStatusSnapshot>>;
  /** Verifies a standalone cash drawer (CD5 over USB) can be reached. Does not open it. */
  connectDrawer: (descriptor: PrinterDescriptor) => Promise<PrinterResult<void>>;
  /** Prints a job on `descriptor`. */
  print: (descriptor: PrinterDescriptor, job: PrintJob) => Promise<PrinterResult<void>>;
  /** Prints a document rendered for the printer's layout (POS Shop). */
  printDocument: (
    descriptor: PrinterDescriptor,
    render: (layout: ReceiptLayout) => ReceiptDocument,
  ) => Promise<PrinterResult<void>>;
  /** Triggers external device / cash drawer `channel`. */
  openDrawer: (
    descriptor: PrinterDescriptor,
    channel: DrawerChannel,
  ) => Promise<PrinterResult<void>>;
}

/**
 * The hook components use to talk to printers. Wraps `PrinterService` with loading and error
 * state so screens never deal with the SDK or with try/catch.
 */
export function usePrinter(): UsePrinterResult {
  const isMounted = useIsMounted();
  const [busyAction, setBusyAction] = useState<PrinterAction | null>(null);
  const [error, setError] = useState<PrinterError | null>(null);

  const run = useCallback(
    async <T>(
      action: PrinterAction,
      task: () => Promise<PrinterResult<T>>,
    ): Promise<PrinterResult<T>> => {
      setBusyAction(action);
      setError(null);
      const result = await task();
      if (isMounted()) {
        setBusyAction(null);
        if (!result.ok) {
          setError(result.error);
        }
      }
      return result;
    },
    [isMounted],
  );

  const connect = useCallback<UsePrinterResult['connect']>(
    (descriptor, options) =>
      run('connect', () => printerService.connectPrinter(descriptor, options)),
    [run],
  );

  const connectDrawer = useCallback<UsePrinterResult['connectDrawer']>(
    descriptor => run('connect', () => printerService.connectDrawer(descriptor)),
    [run],
  );

  const print = useCallback<UsePrinterResult['print']>(
    (descriptor, job) => run('print', () => printerService.print(descriptor, job)),
    [run],
  );

  const printDocument = useCallback<UsePrinterResult['printDocument']>(
    (descriptor, render) => run('print', () => printerService.printDocument(descriptor, render)),
    [run],
  );

  const openDrawer = useCallback<UsePrinterResult['openDrawer']>(
    (descriptor, channel) => run('drawer', () => printerService.openDrawer(descriptor, channel)),
    [run],
  );

  const clearError = useCallback(() => setError(null), []);

  return {
    busyAction,
    error,
    clearError,
    connect,
    connectDrawer,
    print,
    printDocument,
    openDrawer,
  };
}
