import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { strings } from '../i18n/strings';
import { scaleConnections } from '../services/scales/ScaleConnectionManager';
import { ScaleService } from '../services/scales/ScaleService';
import { ScannerService } from '../services/scanners/ScannerService';
import {
  drawerControllerConnections,
  stationConnections,
} from '../services/stations/StationConnectionManager';
import type { Station, StationLinkState, TradeShowEntry } from '../types/station';
import { buildEntries } from '../utils/stations';
import type { ConnectionStatus } from '../types/scanner';
import type { ScaleLinkStatus } from '../types/scale';
import { useTradeShowStore } from '../store/tradeShowStore';
import type { DrawerChannel, ReceiptType } from '../types/printer';
import type { TradeShowItem } from '../types/tradeShow';
import { confirmAlert, showInfoAlert } from '../utils/alerts';
import { getPrinterErrorMessage } from '../utils/printerErrors';
import { getScaleErrorMessage } from '../utils/scale';
import { getScannerErrorMessage } from '../utils/scanner';
import { usePrinter } from './usePrinter';
import { useScaleLinkStatuses } from './useScaleOutput';
import { useScannerState } from './useScanner';
import { useDrawerControllerStates, useStationStates } from './useStations';

export interface TradeShowActions {
  items: TradeShowItem[];
  stations: Station[];
  /** List entries in display order: product rows and station cards. */
  entries: TradeShowEntry[];
  /** Held-connection state of each station. */
  stationStates: ReadonlyMap<string, StationLinkState>;
  /**
   * Connects a station (printer held open, direct scanner connected). Resolves `'needsPrinter'`
   * when the station printer isn't paired yet (the caller opens the printer search).
   */
  connectStation: (station: Station) => Promise<'needsPrinter' | void>;
  /** Confirms and disconnects a station; the printer pairing is kept. */
  disconnectStation: (station: Station) => Promise<void>;
  /** Confirms and deletes a station with its products (swipe → Delete). */
  deleteStation: (station: Station) => Promise<void>;
  /** Opens a station drawer: channel 1 (or the mPOP's built-in drawer) or channel 2. */
  openStationDrawer: (station: Station, channel: DrawerChannel) => Promise<void>;
  moveEntry: (from: number, to: number) => void;
  moveEntryUp: (key: string) => void;
  moveEntryDown: (key: string) => void;
  hasHydrated: boolean;
  /** Whether StarMgsIO scales work on this device (Android 9+ / iOS). */
  scalesSupported: boolean;
  isPrinting: boolean;
  /** Item whose "Test Print" sheet is open, or `null`. */
  receiptSheetItem: TradeShowItem | null;
  openReceiptSheet: (item: TradeShowItem) => void;
  closeReceiptSheet: () => void;
  printReceipt: (receipt: ReceiptType) => Promise<void>;
  /** True while a standalone cash drawer (CD5) is being opened. */
  isOpeningDrawer: boolean;
  /**
   * Opens a directly connected drawer: a CD5 over USB (Android, channel 1) or one of an mC-Connect
   * Drawer's four channels. Shows an alert on failure.
   */
  openDrawer: (item: TradeShowItem, channel: DrawerChannel) => Promise<void>;
  /** Held-connection state of each mC-Connect Drawer row, keyed by item id. */
  drawerControllerStates: ReadonlyMap<string, StationLinkState>;
  /**
   * Connects an mC-Connect Drawer row and keeps it connected. Resolves `'needsPairing'` when it
   * isn't paired yet (the caller opens the device search; it connects once paired).
   */
  connectDrawerController: (item: TradeShowItem) => Promise<'needsPairing' | void>;
  /** Confirms and disconnects an mC-Connect Drawer row; the pairing is kept. */
  disconnectDrawerController: (item: TradeShowItem) => Promise<void>;
  /** Confirms and removes one item. */
  removeItem: (item: TradeShowItem) => Promise<void>;
  /** Confirms and removes all items (or explains that the list is empty). */
  clearAll: () => Promise<void>;
  /** Confirms exiting trade-show mode; resolves `true` when the list was cleared and the screen should close. */
  confirmExit: () => Promise<boolean>;
  /** Connection status of each paired scale, keyed by scale id. */
  scaleStatuses: ReadonlyMap<string, ScaleLinkStatus>;
  /** Connects an item's paired scale (no search) and keeps it connected. */
  connectScale: (item: TradeShowItem) => Promise<void>;
  /** Status of an item's paired scanner (DISCONNECTED unless it is the active scanner). */
  scannerStatusFor: (item: TradeShowItem) => ConnectionStatus;
  /** Connects an item's paired scanner (no pairing) and keeps it connected. */
  connectScanner: (item: TradeShowItem) => Promise<void>;
  /** Confirms and disconnects an item's scanner; the pairing is kept. */
  disconnectScanner: (item: TradeShowItem) => Promise<void>;
  /** Confirms and disconnects an item's scale; the pairing is kept. */
  disconnectScale: (item: TradeShowItem) => Promise<void>;
  /** Confirms and forgets an item's printer connection. */
  disconnect: (item: TradeShowItem) => Promise<void>;
  moveItem: (from: number, to: number) => void;
}

/**
 * Business logic for the Trade Show screen: confirmations, test printing and list editing.
 * Keeps the screen component purely presentational.
 */
export function useTradeShowActions(): TradeShowActions {
  const items = useTradeShowStore(state => state.items);
  const hasHydrated = useTradeShowStore(state => state.hasHydrated);
  const removeFromStore = useTradeShowStore(state => state.removeItem);
  const clearStore = useTradeShowStore(state => state.clearAll);
  const disconnectPrinter = useTradeShowStore(state => state.disconnectPrinter);
  const setScaleAutoConnect = useTradeShowStore(state => state.setScaleAutoConnect);
  const scaleStatuses = useScaleLinkStatuses();
  const scanner = useScannerState();
  const setScannerAutoConnect = useTradeShowStore(state => state.setScannerAutoConnect);
  const moveItem = useTradeShowStore(state => state.moveItem);
  const stations = useTradeShowStore(state => state.stations);
  const setStationAutoConnect = useTradeShowStore(state => state.setStationAutoConnect);
  const moveEntry = useTradeShowStore(state => state.moveEntry);
  const moveEntryUp = useTradeShowStore(state => state.moveEntryUp);
  const moveEntryDown = useTradeShowStore(state => state.moveEntryDown);
  const stationStates = useStationStates();
  const drawerControllerStates = useDrawerControllerStates();
  const setDrawerAutoConnect = useTradeShowStore(state => state.setDrawerAutoConnect);
  const entries = useMemo(() => buildEntries(items, stations), [items, stations]);
  const { print, openDrawer: openDrawerOn, busyAction } = usePrinter();

  const [receiptSheetItem, setReceiptSheetItem] = useState<TradeShowItem | null>(null);

  const openReceiptSheet = useCallback((item: TradeShowItem) => setReceiptSheetItem(item), []);
  const closeReceiptSheet = useCallback(() => setReceiptSheetItem(null), []);

  const printReceipt = useCallback(
    async (receipt: ReceiptType) => {
      const item = receiptSheetItem;
      setReceiptSheetItem(null);
      if (!item?.printer) {
        return;
      }
      const result = await print(item.printer, { kind: 'sampleReceipt', receipt });
      if (!result.ok) {
        showInfoAlert(strings.alerts.printFailedTitle, getPrinterErrorMessage(result.error));
      }
    },
    [print, receiptSheetItem],
  );

  const openDrawer = useCallback(
    async (item: TradeShowItem, channel: DrawerChannel) => {
      if (!item.printer) {
        return;
      }
      // The CD5 has one drawer (channel 1); an mC-Connect Drawer has channels 1–4 and runs the
      // command over its held connection.
      const result = await openDrawerOn(item.printer, channel);
      if (!result.ok) {
        showInfoAlert(strings.alerts.drawerOpenFailedTitle, getPrinterErrorMessage(result.error));
      }
    },
    [openDrawerOn],
  );

  const removeItem = useCallback(
    async (item: TradeShowItem) => {
      const confirmed = await confirmAlert({
        title: strings.alerts.removeDeviceTitle,
        message: strings.alerts.removeDeviceMessage(item.name),
        confirmLabel: strings.common.remove,
        destructive: true,
      });
      if (confirmed) {
        if (item.scale) {
          scaleConnections.forget(item.scale.id).catch(() => undefined);
        }
        if (item.scanner && ScannerService.getState().device?.id === item.scanner.id) {
          ScannerService.disconnect().catch(() => undefined);
        }
        if (item.kind === 'drawerController') {
          drawerControllerConnections.forget(item.id).catch(() => undefined);
        }
        removeFromStore(item.id);
      }
    },
    [removeFromStore],
  );

  const clearAll = useCallback(async () => {
    if (items.length === 0) {
      showInfoAlert(strings.alerts.clearEmptyTitle, strings.alerts.clearEmptyMessage);
      return;
    }
    const confirmed = await confirmAlert({
      title: strings.alerts.clearAllTitle,
      message: strings.alerts.clearAllMessage,
      confirmLabel: strings.alerts.clearAllConfirm,
      cancelLabel: strings.alerts.clearAllCancel,
      destructive: true,
    });
    if (confirmed) {
      scaleConnections.disconnectAll().catch(() => undefined);
      stationConnections.disconnectAll().catch(() => undefined);
      drawerControllerConnections.disconnectAll().catch(() => undefined);
      ScannerService.disconnect().catch(() => undefined);
      clearStore();
    }
  }, [clearStore, items.length]);

  const confirmExit = useCallback(async () => {
    const confirmed = await confirmAlert({
      title: strings.alerts.exitTradeShowTitle,
      message: strings.alerts.exitTradeShowMessage,
      confirmLabel: strings.alerts.exitTradeShowConfirm,
      destructive: true,
    });
    if (confirmed) {
      scaleConnections.disconnectAll().catch(() => undefined);
      stationConnections.disconnectAll().catch(() => undefined);
      drawerControllerConnections.disconnectAll().catch(() => undefined);
      ScannerService.disconnect().catch(() => undefined);
      clearStore();
    }
    return confirmed;
  }, [clearStore]);

  const disconnect = useCallback(
    async (item: TradeShowItem) => {
      const confirmed = await confirmAlert({
        title: strings.alerts.disconnectTitle,
        message: strings.alerts.disconnectMessage,
        confirmLabel: strings.alerts.disconnectConfirm,
        cancelLabel: strings.alerts.disconnectKeep,
        destructive: true,
      });
      if (confirmed) {
        disconnectPrinter(item.id);
      }
    },
    [disconnectPrinter],
  );

  // Scales stay connected for the Trade Show session: connect the ones marked auto-connect when the
  // list is loaded, and disconnect everything when the Trade Show screen goes away.
  useEffect(() => {
    if (!hasHydrated || !ScaleService.isSupported()) {
      return;
    }
    useTradeShowStore
      .getState()
      .items.filter(item => item.scale && item.scaleAutoConnect)
      .forEach(item => {
        if (item.scale) {
          scaleConnections.connect(item.scale).catch(() => undefined);
        }
      });
  }, [hasHydrated]);

  useEffect(
    () => () => {
      scaleConnections.disconnectAll().catch(() => undefined);
      stationConnections.disconnectAll().catch(() => undefined);
      drawerControllerConnections.disconnectAll().catch(() => undefined);
    },
    [],
  );

  // Stations: reconnect the ones marked auto-connect when the list is loaded (silently).
  useEffect(() => {
    if (!hasHydrated) {
      return;
    }
    const { stations: saved, items: savedItems } = useTradeShowStore.getState();
    saved
      .filter(station => station.autoConnect)
      .forEach(station => {
        const printer = savedItems.find(item => item.id === station.printerItemId)?.printer;
        if (printer) {
          stationConnections
            .connect(station.id, printer, {
              inputDevice: station.scannerMode === 'printer' && station.scannerItemId !== null,
            })
            .catch(() => undefined);
        }
      });
  }, [hasHydrated]);

  // Keep held connections in step with the list:
  // - a station whose printer pairing was forgotten or changed releases the old connection;
  // - a station waiting for its printer (Connect → printer search) connects once it is paired.
  const pairedPrinters = useRef(new Map<string, string | null>());
  useEffect(() => {
    if (!hasHydrated) {
      return;
    }
    stations.forEach(station => {
      const printer = items.find(item => item.id === station.printerItemId)?.printer ?? null;
      const target = stationConnections.getTarget(station.id);
      if (target && (!printer || printer.identifier !== target.identifier)) {
        stationConnections.disconnect(station.id).catch(() => undefined);
      }
      const before = pairedPrinters.current.get(station.id);
      if (before === null && printer && station.autoConnect && !target) {
        stationConnections
          .connect(station.id, printer, {
            inputDevice: station.scannerMode === 'printer' && station.scannerItemId !== null,
          })
          .catch(() => undefined);
      }
      pairedPrinters.current.set(station.id, printer?.identifier ?? null);
    });
  }, [hasHydrated, items, stations]);

  // Stations deleted (editor, product removed): release their printer connection.
  useEffect(() => {
    const ids = new Set(stations.map(station => station.id));
    [...stationConnections.getStates().keys()]
      .filter(id => !ids.has(id))
      .forEach(id => {
        stationConnections.forget(id).catch(() => undefined);
      });
  }, [stations]);

  // mC-Connect Drawer rows: reconnect the ones marked auto-connect when the list is loaded, release
  // a link whose pairing was forgotten or changed, connect one right after it is paired, and forget
  // links of removed rows.
  const pairedControllers = useRef(new Map<string, string | null>());
  useEffect(() => {
    if (!hasHydrated) {
      return;
    }
    const controllers = items.filter(item => item.kind === 'drawerController');
    controllers.forEach(item => {
      const target = drawerControllerConnections.getTarget(item.id);
      if (target && (!item.printer || item.printer.identifier !== target.identifier)) {
        drawerControllerConnections.disconnect(item.id).catch(() => undefined);
      }
      const before = pairedControllers.current.get(item.id);
      const changed = before !== (item.printer?.identifier ?? null);
      if (item.printer && item.drawerAutoConnect && (changed || before === undefined)) {
        drawerControllerConnections
          .connect(item.id, item.printer, { inputDevice: false })
          .catch(() => undefined);
      }
      pairedControllers.current.set(item.id, item.printer?.identifier ?? null);
    });
    const ids = new Set(controllers.map(item => item.id));
    [...drawerControllerConnections.getStates().keys()]
      .filter(id => !ids.has(id))
      .forEach(id => {
        pairedControllers.current.delete(id);
        drawerControllerConnections.forget(id).catch(() => undefined);
      });
  }, [hasHydrated, items]);

  const connectDrawerController = useCallback(
    async (item: TradeShowItem): Promise<'needsPairing' | void> => {
      if (!item.printer) {
        return 'needsPairing'; // Pairing turns auto-connect on; it connects once paired.
      }
      setDrawerAutoConnect(item.id, true);
      const result = await drawerControllerConnections.connect(item.id, item.printer, {
        inputDevice: false,
      });
      if (!result.ok) {
        showInfoAlert(strings.alerts.connectionFailedTitle, getPrinterErrorMessage(result.error));
      }
    },
    [setDrawerAutoConnect],
  );

  const disconnectDrawerController = useCallback(
    async (item: TradeShowItem) => {
      const confirmed = await confirmAlert({
        title: strings.alerts.disconnectTitle,
        message: strings.alerts.disconnectDrawerControllerMessage,
        confirmLabel: strings.alerts.disconnectConfirm,
        cancelLabel: strings.alerts.disconnectKeep,
        destructive: true,
      });
      if (confirmed) {
        setDrawerAutoConnect(item.id, false);
        await drawerControllerConnections.disconnect(item.id);
      }
    },
    [setDrawerAutoConnect],
  );

  const scannerStatusFor = useCallback(
    (item: TradeShowItem): ConnectionStatus =>
      item.scanner && scanner.device?.id === item.scanner.id ? scanner.status : 'DISCONNECTED',
    [scanner.device?.id, scanner.status],
  );

  const connectScanner = useCallback(
    async (item: TradeShowItem) => {
      if (!item.scanner) {
        return;
      }
      setScannerAutoConnect(item.id, true);
      const result = await ScannerService.connect(item.scanner);
      if (!result.ok) {
        showInfoAlert(strings.alerts.connectionFailedTitle, getScannerErrorMessage(result.error));
      }
    },
    [setScannerAutoConnect],
  );

  const disconnectScanner = useCallback(
    async (item: TradeShowItem) => {
      if (!item.scanner) {
        return;
      }
      const confirmed = await confirmAlert({
        title: strings.alerts.disconnectTitle,
        message: strings.alerts.disconnectScannerMessage,
        confirmLabel: strings.alerts.disconnectConfirm,
        cancelLabel: strings.alerts.disconnectKeep,
        destructive: true,
      });
      if (confirmed) {
        setScannerAutoConnect(item.id, false);
        if (ScannerService.getState().device?.id === item.scanner.id) {
          await ScannerService.disconnect();
        }
      }
    },
    [setScannerAutoConnect],
  );

  const connectScale = useCallback(
    async (item: TradeShowItem) => {
      if (!item.scale) {
        return;
      }
      setScaleAutoConnect(item.id, true);
      const result = await scaleConnections.connect(item.scale);
      if (!result.ok) {
        showInfoAlert(strings.scaleOutput.connectFailedTitle, getScaleErrorMessage(result.error));
      }
    },
    [setScaleAutoConnect],
  );

  const disconnectScale = useCallback(
    async (item: TradeShowItem) => {
      if (!item.scale) {
        return;
      }
      const confirmed = await confirmAlert({
        title: strings.alerts.disconnectTitle,
        message: strings.alerts.disconnectScaleMessage,
        confirmLabel: strings.alerts.disconnectConfirm,
        cancelLabel: strings.alerts.disconnectKeep,
        destructive: true,
      });
      if (confirmed) {
        setScaleAutoConnect(item.id, false);
        await scaleConnections.disconnect(item.scale.id);
      }
    },
    [setScaleAutoConnect],
  );

  const connectStation = useCallback(
    async (station: Station): Promise<'needsPrinter' | void> => {
      const current = useTradeShowStore.getState();
      const printer = current.items.find(item => item.id === station.printerItemId)?.printer;
      setStationAutoConnect(station.id, true);
      if (!printer) {
        return 'needsPrinter'; // Connects automatically once the printer search pairs it.
      }
      const scannerItem = current.items.find(item => item.id === station.scannerItemId);
      if (station.scannerMode === 'direct' && scannerItem?.scanner) {
        setScannerAutoConnect(scannerItem.id, true);
        ScannerService.connect(scannerItem.scanner).catch(() => undefined);
      }
      const result = await stationConnections.connect(station.id, printer, {
        inputDevice: station.scannerMode === 'printer' && station.scannerItemId !== null,
      });
      if (!result.ok) {
        showInfoAlert(strings.stations.connectFailedTitle, getPrinterErrorMessage(result.error));
      }
    },
    [setScannerAutoConnect, setStationAutoConnect],
  );

  const disconnectStation = useCallback(
    async (station: Station) => {
      const confirmed = await confirmAlert({
        title: strings.alerts.disconnectTitle,
        message: strings.stations.disconnectMessage,
        confirmLabel: strings.alerts.disconnectConfirm,
        cancelLabel: strings.alerts.disconnectKeep,
        destructive: true,
      });
      if (!confirmed) {
        return;
      }
      setStationAutoConnect(station.id, false);
      const scannerItem = useTradeShowStore
        .getState()
        .items.find(item => item.id === station.scannerItemId);
      if (station.scannerMode === 'direct' && scannerItem?.scanner) {
        setScannerAutoConnect(scannerItem.id, false);
        if (ScannerService.getState().device?.id === scannerItem.scanner.id) {
          await ScannerService.disconnect();
        }
      }
      await stationConnections.disconnect(station.id);
    },
    [setScannerAutoConnect, setStationAutoConnect],
  );

  const deleteStationFromStore = useTradeShowStore(state => state.deleteStation);
  const deleteStation = useCallback(
    async (station: Station) => {
      const confirmed = await confirmAlert({
        title: strings.stations.deleteTitle,
        message: strings.stations.deleteMessage(station.name),
        confirmLabel: strings.common.delete,
        destructive: true,
      });
      if (!confirmed) {
        return;
      }
      stationConnections.forget(station.id).catch(() => undefined);
      const stationScanner = useTradeShowStore
        .getState()
        .items.find(item => item.id === station.scannerItemId)?.scanner;
      if (stationScanner && ScannerService.getState().device?.id === stationScanner.id) {
        ScannerService.disconnect().catch(() => undefined);
      }
      deleteStationFromStore(station.id);
    },
    [deleteStationFromStore],
  );

  const openStationDrawer = useCallback(
    async (station: Station, channel: DrawerChannel) => {
      const printer = useTradeShowStore
        .getState()
        .items.find(item => item.id === station.printerItemId)?.printer;
      if (!printer) {
        return;
      }
      // Both drawers hang off the DK port: channel 1 (also the mPOP's built-in drawer) or channel 2.
      const result = await openDrawerOn(printer, channel);
      if (!result.ok) {
        showInfoAlert(strings.alerts.drawerOpenFailedTitle, getPrinterErrorMessage(result.error));
      }
    },
    [openDrawerOn],
  );

  return {
    items,
    stations,
    entries,
    stationStates,
    connectStation,
    disconnectStation,
    openStationDrawer,
    deleteStation,
    moveEntry,
    moveEntryUp,
    moveEntryDown,
    hasHydrated,
    scalesSupported: ScaleService.isSupported(),
    isPrinting: busyAction === 'print',
    receiptSheetItem,
    openReceiptSheet,
    closeReceiptSheet,
    printReceipt,
    isOpeningDrawer: busyAction === 'drawer',
    openDrawer,
    drawerControllerStates,
    connectDrawerController,
    disconnectDrawerController,
    removeItem,
    clearAll,
    confirmExit,
    disconnect,
    scaleStatuses,
    scannerStatusFor,
    connectScanner,
    disconnectScanner,
    connectScale,
    disconnectScale,
    moveItem,
  };
}
