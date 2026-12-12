import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { POS_PRODUCTS } from '../data/posProducts';
import { strings } from '../i18n/strings';
import { buildBarcodeSheet, buildPosReceipt } from '../services/printer/receipts/posReceipt';
import { ScannerService } from '../services/scanners/ScannerService';
import {
  IDLE_STATION,
  POS_LINK,
  posConnections,
  posDrawerConnections,
} from '../services/stations/StationConnectionManager';
import { usePosStore } from '../store/posStore';
import type { PrinterResult } from '../types/printer';
import type { PosProduct, Sale } from '../types/pos';
import type { StationLinkState } from '../types/station';
import { showInfoAlert } from '../utils/alerts';
import { findProductByBarcode } from '../utils/pos';
import {
  effectivePosDrawer,
  effectivePosScanner,
  isLinkActive,
  posDeviceLines,
  posDrawerOpen,
  type PosDeviceLine,
} from '../utils/posStation';
import { getPrinterErrorMessage } from '../utils/printerErrors';
import { usePrinter } from './usePrinter';
import { useScannerState } from './useScanner';

function usePosPrinterLink(): StationLinkState {
  const states = useSyncExternalStore(
    posConnections.subscribe,
    posConnections.getStates,
    posConnections.getStates,
  );
  return states.get(POS_LINK) ?? IDLE_STATION;
}

function usePosDrawerLink(): StationLinkState {
  const states = useSyncExternalStore(
    posDrawerConnections.subscribe,
    posDrawerConnections.getStates,
    posDrawerConnections.getStates,
  );
  return states.get(POS_LINK) ?? IDLE_STATION;
}

/** Connects every configured POS device (printer held open, mC-Connect Drawer, direct scanner). */
async function connectPosStation(): Promise<PrinterResult<void>> {
  const { station } = usePosStore.getState();
  const drawer = effectivePosDrawer(station);
  const scanner = effectivePosScanner(station);
  if (scanner.mode === 'direct' && scanner.device) {
    ScannerService.connect(scanner.device).catch(() => undefined);
  }
  if (drawer.kind === 'controller' && drawer.device) {
    posDrawerConnections
      .connect(POS_LINK, drawer.device, { inputDevice: false })
      .catch(() => undefined);
  } else {
    posDrawerConnections.disconnect(POS_LINK).catch(() => undefined);
  }
  if (!station.printer) {
    await posConnections.disconnect(POS_LINK);
    return { ok: true, value: undefined };
  }
  return posConnections.connect(POS_LINK, station.printer, {
    inputDevice: scanner.mode === 'printer',
  });
}

/** Releases the POS printer and drawer links (a direct scanner stays app-wide). */
async function disconnectPosStation(): Promise<void> {
  await Promise.all([
    posConnections.disconnect(POS_LINK),
    posDrawerConnections.disconnect(POS_LINK),
  ]);
}

export interface PosStationControls {
  lines: { printer: PosDeviceLine; drawer: PosDeviceLine; scanner: PosDeviceLine };
  /** Any POS link is connected or (re)connecting: the station button disconnects. */
  isActive: boolean;
  printerConnected: boolean;
  /** Drawer open/closed (`null` while unknown or not reported). */
  drawerOpen: boolean | null;
  hasPrinter: boolean;
  hasDrawer: boolean;
  isPrinting: boolean;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  /** Opens the POS drawer. Alerts on failure. Resolves `true` when it opened. */
  openDrawer: () => Promise<boolean>;
  /** Prints the customer receipt. Resolves the error (or `null`) so checkout can carry on. */
  printReceipt: (sale: Sale, options?: { reprint?: boolean }) => Promise<string | null>;
  printBarcodeSheet: () => Promise<void>;
  /** Test print on the POS printer (the "Success!" connection receipt). */
  testPrint: () => Promise<void>;
}

/** POS station state and actions for the shop, checkout and settings screens. */
export function usePosStation(): PosStationControls {
  const station = usePosStore(state => state.station);
  const settings = usePosStore(state => state.settings);
  const setAutoConnect = usePosStore(state => state.setAutoConnect);
  const printerLink = usePosPrinterLink();
  const drawerLink = usePosDrawerLink();
  const scanner = useScannerState();
  const { busyAction, openDrawer: openDrawerOn, printDocument, print } = usePrinter();

  const drawer = effectivePosDrawer(station);
  const scannerConfig = effectivePosScanner(station);
  const scannerStatus =
    scannerConfig.mode === 'direct' &&
    scannerConfig.device &&
    scanner.device?.id === scannerConfig.device.id
      ? scanner.status
      : 'DISCONNECTED';
  const lines = useMemo(
    () => posDeviceLines(station, printerLink, drawerLink, scannerStatus),
    [drawerLink, printerLink, scannerStatus, station],
  );

  const connect = useCallback(async () => {
    setAutoConnect(true);
    const result = await connectPosStation();
    if (!result.ok) {
      showInfoAlert(strings.stations.connectFailedTitle, getPrinterErrorMessage(result.error));
    }
  }, [setAutoConnect]);

  const disconnect = useCallback(async () => {
    setAutoConnect(false);
    await disconnectPosStation();
  }, [setAutoConnect]);

  const openDrawer = useCallback(async (): Promise<boolean> => {
    const current = effectivePosDrawer(usePosStore.getState().station);
    const target =
      current.kind === 'printer'
        ? usePosStore.getState().station.printer
        : current.kind === 'controller'
        ? current.device
        : null;
    if (current.kind === 'none' || !target) {
      showInfoAlert(strings.pos.noDrawerTitle, strings.pos.noDrawerMessage);
      return false;
    }
    const result = await openDrawerOn(target, current.channel);
    if (!result.ok) {
      showInfoAlert(strings.alerts.drawerOpenFailedTitle, getPrinterErrorMessage(result.error));
      return false;
    }
    return true;
  }, [openDrawerOn]);

  const printReceipt = useCallback(
    async (sale: Sale, options: { reprint?: boolean } = {}): Promise<string | null> => {
      const { station: current, settings: shop } = usePosStore.getState();
      if (!current.printer) {
        return strings.pos.noPrinterMessage;
      }
      const result = await printDocument(current.printer, layout =>
        buildPosReceipt(sale, shop, layout, options),
      );
      return result.ok ? null : getPrinterErrorMessage(result.error);
    },
    [printDocument],
  );

  const printBarcodeSheet = useCallback(async () => {
    if (!station.printer) {
      showInfoAlert(strings.pos.noPrinterTitle, strings.pos.noPrinterMessage);
      return;
    }
    const result = await printDocument(station.printer, layout =>
      buildBarcodeSheet(POS_PRODUCTS, settings, layout),
    );
    if (!result.ok) {
      showInfoAlert(strings.alerts.printFailedTitle, getPrinterErrorMessage(result.error));
    }
  }, [printDocument, settings, station.printer]);

  const testPrint = useCallback(async () => {
    if (!station.printer) {
      showInfoAlert(strings.pos.noPrinterTitle, strings.pos.noPrinterMessage);
      return;
    }
    const result = await print(station.printer, { kind: 'connectionTest' });
    if (!result.ok) {
      showInfoAlert(strings.alerts.printFailedTitle, getPrinterErrorMessage(result.error));
    }
  }, [print, station.printer]);

  return {
    lines,
    isActive: isLinkActive(printerLink.status) || isLinkActive(drawerLink.status),
    printerConnected: printerLink.status === 'connected',
    drawerOpen: posDrawerOpen(drawer, printerLink, drawerLink),
    hasPrinter: station.printer !== null,
    hasDrawer: drawer.kind !== 'none',
    isPrinting: busyAction === 'print',
    connect,
    disconnect,
    openDrawer,
    printReceipt,
    printBarcodeSheet,
    testPrint,
  };
}

/**
 * POS Shop session: connects the station when the shop opens (when auto-connect is on) and
 * releases it when the shop closes. Use once, in the shop screen.
 */
export function usePosSession(): void {
  const hasHydrated = usePosStore(state => state.hasHydrated);
  useEffect(() => {
    if (!hasHydrated) {
      return;
    }
    const { autoConnect, station } = usePosStore.getState();
    if (autoConnect && station.printer) {
      connectPosStation().catch(() => undefined);
    }
  }, [hasHydrated]);
  useEffect(
    () => () => {
      disconnectPosStation().catch(() => undefined);
    },
    [],
  );
}

/** Re-applies the station after a change in POS Settings, when the station is in use. */
export function reconnectPosStationIfActive(): void {
  const active =
    isLinkActive(posConnections.getLink(POS_LINK).status) ||
    isLinkActive(posDrawerConnections.getLink(POS_LINK).status);
  if (active || usePosStore.getState().autoConnect) {
    connectPosStation().catch(() => undefined);
  }
}

/**
 * While `enabled`, every scan adds its product to the cart; unknown barcodes call `onUnknown`.
 * Scans come from the direct scanner or the scanner plugged into the POS printer.
 */
export function useScanToCart(enabled: boolean, onUnknown: (code: string) => void): void {
  const addProduct = usePosStore(state => state.addProduct);
  const onUnknownRef = useRef(onUnknown);
  onUnknownRef.current = onUnknown;
  useEffect(() => {
    if (!enabled) {
      return;
    }
    return ScannerService.onScan(scan => {
      const product: PosProduct | undefined = findProductByBarcode(POS_PRODUCTS, scan.data);
      if (product) {
        addProduct(product.id);
      } else if (scan.data.trim()) {
        onUnknownRef.current(scan.data.trim());
      }
    });
  }, [addProduct, enabled]);
}
