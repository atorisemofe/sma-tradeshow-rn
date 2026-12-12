import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { ScannerService, type ScannerState } from '../services/scanners/ScannerService';
import { usePosStore } from '../store/posStore';
import { useTradeShowStore } from '../store/tradeShowStore';
import type {
  PairingCodeType,
  ScannerDevice,
  ScannerError,
  ScannerPairingMode,
} from '../types/scanner';
import { confirmDeviceNotInUse } from '../utils/deviceUsage';
import { useIsMounted } from './useIsMounted';

/** Live scanner connection state (status, active device, Bluetooth state, last error). */
export function useScannerState(): ScannerState {
  return useSyncExternalStore(
    ScannerService.subscribe,
    ScannerService.getState,
    ScannerService.getState,
  );
}

export interface ScannerPairingState {
  mode: ScannerPairingMode;
  isMock: boolean;
  /** iOS: base64 PNG of the pairing barcode. */
  pairingImage: string | null;
  codeType: PairingCodeType;
  toggleCodeType: () => void;
  /** Scanners found (Android USB list / mock), or the scanner that paired (iOS). */
  devices: ScannerDevice[];
  isDiscovering: boolean;
  error: ScannerError | null;
  /** Restart pairing / discovery. */
  discover: () => Promise<void>;
}

/**
 * Pairing view-model: iOS shows the SDK's pairing barcode and waits for the scanner to read it;
 * Android lists plugged-in USB scanners. Discovery stops when the screen closes.
 *
 * @param onPaired Called with the scanner that paired by barcode (iOS).
 * @param enabled Start the pairing window / discovery only while true (iOS: step 2 of the screen).
 */
export function useScannerPairing(
  onPaired: (device: ScannerDevice) => void,
  enabled = true,
): ScannerPairingState {
  const isMounted = useIsMounted();
  const mode = ScannerService.pairingMode;
  const [codeType, setCodeType] = useState<PairingCodeType>('dataMatrix');
  const [pairingImage, setPairingImage] = useState<string | null>(null);
  const [devices, setDevices] = useState<ScannerDevice[]>([]);
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [error, setError] = useState<ScannerError | null>(null);

  useEffect(() => {
    if (mode !== 'barcode' || !enabled) {
      return;
    }
    ScannerService.getPairingImage(codeType)
      .then(result => {
        if (isMounted()) {
          setPairingImage(result.ok ? result.value : null);
        }
      })
      .catch(() => undefined);
  }, [codeType, enabled, isMounted, mode]);

  const discover = useCallback(async () => {
    setError(null);
    setDevices([]);
    setIsDiscovering(true);
    const result = await ScannerService.discover();
    if (!isMounted()) {
      return;
    }
    setIsDiscovering(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setDevices(result.value);
    const paired = result.value[0];
    if (mode === 'barcode' && paired) {
      onPaired(paired);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMounted, mode]);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    discover().catch(() => undefined);
    return () => ScannerService.stopDiscovery();
  }, [discover, enabled]);

  const toggleCodeType = useCallback(
    () => setCodeType(current => (current === 'dataMatrix' ? 'code128' : 'dataMatrix')),
    [],
  );

  return {
    mode,
    isMock: ScannerService.isMock,
    pairingImage,
    codeType,
    toggleCodeType,
    devices,
    isDiscovering,
    error,
    discover,
  };
}

/** How long the pairing screen waits for the SDK to reconnect a remembered scanner before step 1. */
const PAIRED_SCANNER_WAIT_MS = 2_500;

/**
 * iOS: scanners already paired with (and connected to) this iPad, so Connect can skip the pairing
 * codes. Refreshes whenever the SDK reports a scanner. `isChecking` stays true for a short grace
 * period while the SDK reconnects remembered scanners. Android/mock: always [].
 */
export function usePairedScanners(): { scanners: ScannerDevice[]; isChecking: boolean } {
  const isMounted = useIsMounted();
  const [scanners, setScanners] = useState<ScannerDevice[]>([]);
  const [isChecking, setIsChecking] = useState(ScannerService.pairingMode === 'barcode');

  useEffect(() => {
    if (ScannerService.pairingMode !== 'barcode') {
      return;
    }
    const refresh = (): void => {
      ScannerService.getPairedScanners()
        .then(found => {
          if (!isMounted()) {
            return;
          }
          setScanners(found);
          if (found.length > 0) {
            setIsChecking(false);
          }
        })
        .catch(() => undefined);
    };
    refresh();
    const timer = setTimeout(() => {
      if (isMounted()) {
        setIsChecking(false);
      }
    }, PAIRED_SCANNER_WAIT_MS);
    const unsubscribe = ScannerService.onDeviceFound(refresh);
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [isMounted]);

  return { scanners, isChecking };
}

/**
 * Connects the chosen scanner and saves it on the trade-show item, or as the POS station's direct
 * scanner when `itemId` is undefined (v2.5).
 * @returns the connect error, or `null` when paired.
 */
export function useScannerPairingFlow(itemId: string | undefined): {
  isConnecting: boolean;
  /** Resolves `'cancelled'` when the user backs out of the "already paired" warning. */
  pair: (device: ScannerDevice) => Promise<ScannerError | null | 'cancelled'>;
} {
  const isMounted = useIsMounted();
  const [isConnecting, setIsConnecting] = useState(false);
  const pair = useCallback(
    async (device: ScannerDevice): Promise<ScannerError | null | 'cancelled'> => {
      if (itemId) {
        const { items, stations } = useTradeShowStore.getState();
        if (
          !(await confirmDeviceNotInUse(items, stations, itemId, {
            kind: 'scanner',
            id: device.id,
          }))
        ) {
          return 'cancelled';
        }
      }
      setIsConnecting(true);
      const result = await ScannerService.connect(device);
      if (isMounted()) {
        setIsConnecting(false);
      }
      if (!result.ok) {
        return result.error;
      }
      if (itemId) {
        useTradeShowStore.getState().assignScanner(itemId, device);
      } else {
        usePosStore.getState().setDirectScanner(device);
      }
      return null;
    },
    [isMounted, itemId],
  );
  return { isConnecting, pair };
}

/**
 * Every scan's text while the calling screen is mounted, oldest first — one line per scan, like the
 * Swift app's scan text box. Capped at `limit` lines (oldest dropped).
 */
export function useScanLog(limit = 500): { lines: string[]; clear: () => void } {
  const [lines, setLines] = useState<string[]>([]);
  useEffect(
    () => ScannerService.onScan(scan => setLines(current => [...current, scan.data].slice(-limit))),
    [limit],
  );
  const clear = useCallback(() => setLines([]), []);
  return { lines, clear };
}
