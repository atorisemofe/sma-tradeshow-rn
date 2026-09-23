import { useCallback, useEffect, useRef, useState } from 'react';
import { appConfig } from '../config/appConfig';
import { printerService } from '../services/printer/PrinterService';
import type { PrinterDescriptor, PrinterError, PrinterInterface } from '../types/printer';
import { useIsMounted } from './useIsMounted';

export interface PrinterDiscoveryState {
  /** Printers found so far (updated progressively while discovering). */
  printers: PrinterDescriptor[];
  isDiscovering: boolean;
  /** Set when the last discovery failed (permission denied, Bluetooth off, ...). */
  error: PrinterError | null;
  /** True once at least one discovery has completed (used to show "No Devices Found"). */
  hasCompleted: boolean;
  /** Starts (or restarts) discovery on the configured interfaces. */
  discover: () => Promise<void>;
  /** Stops a running discovery. */
  stop: () => Promise<void>;
}

/**
 * Discovers printers on all configured interfaces (legacy `SMPort.searchPrinter("ALL:")`).
 *
 * @param options.autoStart Start discovering when the component mounts (default `true`).
 * @param options.interfaces Interfaces to search (default: `appConfig.printer.discoveryInterfaces`).
 * @returns Discovery state plus `discover`/`stop` actions. Discovery is stopped on unmount.
 */
export function usePrinterDiscovery(
  options: { autoStart?: boolean; interfaces?: readonly PrinterInterface[] } = {},
): PrinterDiscoveryState {
  const autoStart = options.autoStart ?? true;
  const interfaces = options.interfaces ?? appConfig.printer.discoveryInterfaces;
  /** Joined key so a new array with the same interfaces doesn't restart discovery. */
  const interfacesKey = interfaces.join(',');
  const isMounted = useIsMounted();
  const [printers, setPrinters] = useState<PrinterDescriptor[]>([]);
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [error, setError] = useState<PrinterError | null>(null);
  const [hasCompleted, setHasCompleted] = useState(false);
  /** Identifies the latest run; results and callbacks from older runs are ignored. */
  const runId = useRef(0);

  const discover = useCallback(async () => {
    const run = ++runId.current;
    const isLatest = (): boolean => isMounted() && run === runId.current;
    setPrinters([]);
    setError(null);
    setIsDiscovering(true);
    const result = await printerService.discoverPrinters({
      interfaces: interfacesKey.split(',') as PrinterInterface[],
      timeoutMs: appConfig.printer.discoveryTimeoutMs,
      onFound: printer => {
        if (isLatest()) {
          setPrinters(current => [...current, printer]);
        }
      },
    });
    if (!isLatest()) {
      return;
    }
    if (result.ok) {
      setPrinters(result.value);
    } else {
      setError(result.error);
    }
    setIsDiscovering(false);
    setHasCompleted(true);
  }, [interfacesKey, isMounted]);

  const stop = useCallback(() => printerService.stopDiscovery(), []);

  useEffect(() => {
    if (autoStart) {
      discover().catch(() => undefined);
    }
    return () => {
      printerService.stopDiscovery().catch(() => undefined);
    };
  }, [autoStart, discover]);

  return { printers, isDiscovering, error, hasCompleted, discover, stop };
}
