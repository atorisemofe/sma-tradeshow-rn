import React, { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { DevScanButton } from '../components/DevScanButton';
import { appConfig } from '../config/appConfig';
import { ScannerFocusContext, useScannerFocusRegistry } from '../hooks/useScannerFocusRegistry';
import { ScannerService } from '../services/scanners/ScannerService';
import { useTradeShowStore } from '../store/tradeShowStore';
import { supportsScannerConnection } from '../utils/scannerModels';
import { findStationForItem, isPrinterScanner } from '../utils/stations';

/**
 * Wrap at the app root. Initialises ScannerService (iOS: Bluetooth permission prompt on first run),
 * owns the focus registry that routes scans to the focused scanner-aware field, pauses discovery in
 * the background, and reconnects the paired scanner (auto-connect) once the saved list is loaded, so
 * scans work anywhere in the app (e.g. Catalog search).
 */
export function ScannerProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const registry = useScannerFocusRegistry();
  const hasHydrated = useTradeShowStore(state => state.hasHydrated);

  useEffect(() => {
    ScannerService.init().catch(() => undefined);
    const unsubscribeScans = ScannerService.onScan(scan => registry.dispatch(scan));
    const appStateSubscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        ScannerService.resume();
      } else if (state === 'background') {
        ScannerService.pause();
      }
    });
    return () => {
      unsubscribeScans();
      appStateSubscription.remove();
    };
  }, [registry]);

  useEffect(() => {
    if (!hasHydrated) {
      return;
    }
    const { items, stations } = useTradeShowStore.getState();
    const paired = items.find(
      item =>
        item.scanner &&
        item.scannerAutoConnect &&
        // A station scanner plugged into its printer doesn't use its own connection.
        !isPrinterScanner(findStationForItem(stations, item.id), item.id) &&
        (ScannerService.isMock || supportsScannerConnection(item.name, Platform.OS)),
    );
    if (paired?.scanner) {
      ScannerService.connect(paired.scanner).catch(() => undefined);
    }
  }, [hasHydrated]);

  return (
    <ScannerFocusContext.Provider value={registry}>
      {children}
      {appConfig.scanner.showDevScanButton ? <DevScanButton /> : null}
    </ScannerFocusContext.Provider>
  );
}
