import { useCallback, useEffect, useRef, useState } from 'react';
import { appConfig } from '../config/appConfig';
import { printerService } from '../services/printer/PrinterService';
import type { PrinterDescriptor, PrinterError, PrinterStatusSnapshot } from '../types/printer';
import { useIsMounted } from './useIsMounted';

export type PrinterConnectionState = 'checking' | 'online' | 'offline';

export interface UsePrinterStatusResult {
  connection: PrinterConnectionState;
  status: PrinterStatusSnapshot | null;
  error: PrinterError | null;
  /** Triggers an immediate refresh. */
  refresh: () => Promise<void>;
}

/**
 * Polls a printer's status while the calling screen is mounted
 * (legacy Device Status 5-second timer; Phase 1 note A4, approach 1).
 *
 * @param descriptor Printer to poll; polling is disabled when `null`.
 * @param intervalMs Poll interval (defaults to `appConfig.printer.statusPollIntervalMs`).
 */
export function usePrinterStatus(
  descriptor: PrinterDescriptor | null,
  intervalMs: number = appConfig.printer.statusPollIntervalMs,
): UsePrinterStatusResult {
  const isMounted = useIsMounted();
  const [connection, setConnection] = useState<PrinterConnectionState>('checking');
  const [status, setStatus] = useState<PrinterStatusSnapshot | null>(null);
  const [error, setError] = useState<PrinterError | null>(null);
  /** Descriptor of the request currently in flight (prevents overlapping polls for the same printer). */
  const inFlight = useRef<PrinterDescriptor | null>(null);
  /** Latest descriptor, so results for a previous printer are discarded. */
  const latest = useRef(descriptor);
  latest.current = descriptor;

  const refresh = useCallback(async () => {
    if (!descriptor || inFlight.current === descriptor) {
      return;
    }
    inFlight.current = descriptor;
    const result = await printerService.getStatus(descriptor);
    if (inFlight.current === descriptor) {
      inFlight.current = null;
    }
    if (!isMounted() || latest.current !== descriptor) {
      return;
    }
    if (result.ok) {
      setStatus(result.value);
      setError(null);
      setConnection('online');
    } else {
      setStatus(null);
      setError(result.error);
      setConnection('offline');
    }
  }, [descriptor, isMounted]);

  useEffect(() => {
    if (!descriptor) {
      return undefined;
    }
    refresh().catch(() => undefined);
    const timer = setInterval(() => {
      refresh().catch(() => undefined);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [descriptor, intervalMs, refresh]);

  return { connection, status, error, refresh };
}
