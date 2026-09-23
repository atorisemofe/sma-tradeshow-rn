import { useCallback, useEffect, useState } from 'react';
import { strings } from '../i18n/strings';
import { scaleConnections } from '../services/scales/ScaleConnectionManager';
import { ScaleService } from '../services/scales/ScaleService';
import type { ScaleLinkStatus } from '../types/scale';
import { useTradeShowStore } from '../store/tradeShowStore';
import type { ReceiptType } from '../types/printer';
import type { TradeShowItem } from '../types/tradeShow';
import { confirmAlert, showInfoAlert } from '../utils/alerts';
import { getPrinterErrorMessage } from '../utils/printerErrors';
import { getScaleErrorMessage } from '../utils/scale';
import { usePrinter } from './usePrinter';
import { useScaleLinkStatuses } from './useScaleOutput';

export interface TradeShowActions {
  items: TradeShowItem[];
  hasHydrated: boolean;
  /** Whether StarMgsIO scales work on this device (Android 9+ / iOS). */
  scalesSupported: boolean;
  isEditing: boolean;
  toggleEditing: () => void;
  isPrinting: boolean;
  /** Item whose "Test Print" sheet is open, or `null`. */
  receiptSheetItem: TradeShowItem | null;
  openReceiptSheet: (item: TradeShowItem) => void;
  closeReceiptSheet: () => void;
  printReceipt: (receipt: ReceiptType) => Promise<void>;
  /** True while a standalone cash drawer (CD5) is being opened. */
  isOpeningDrawer: boolean;
  /** Opens a directly connected cash drawer (CD5 over USB, Android). Shows an alert on failure. */
  openDrawer: (item: TradeShowItem) => Promise<void>;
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
  /** Confirms and disconnects an item's scale; the pairing is kept. */
  disconnectScale: (item: TradeShowItem) => Promise<void>;
  /** Confirms and forgets an item's printer connection. */
  disconnect: (item: TradeShowItem) => Promise<void>;
  moveItem: (from: number, to: number) => void;
  moveUp: (item: TradeShowItem) => void;
  moveDown: (item: TradeShowItem) => void;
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
  const moveItem = useTradeShowStore(state => state.moveItem);
  const moveItemUp = useTradeShowStore(state => state.moveItemUp);
  const moveItemDown = useTradeShowStore(state => state.moveItemDown);
  const { print, openDrawer: openDrawerOn, busyAction } = usePrinter();

  const [isEditing, setIsEditing] = useState(false);
  const [receiptSheetItem, setReceiptSheetItem] = useState<TradeShowItem | null>(null);

  const toggleEditing = useCallback(() => setIsEditing(editing => !editing), []);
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
    async (item: TradeShowItem) => {
      if (!item.printer) {
        return;
      }
      // The CD5 has one drawer; channel 1 is the drawer itself.
      const result = await openDrawerOn(item.printer, 1);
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
      clearStore();
      setIsEditing(false);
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
    },
    [],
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

  const moveUp = useCallback((item: TradeShowItem) => moveItemUp(item.id), [moveItemUp]);
  const moveDown = useCallback((item: TradeShowItem) => moveItemDown(item.id), [moveItemDown]);

  return {
    items,
    hasHydrated,
    scalesSupported: ScaleService.isSupported(),
    isEditing,
    toggleEditing,
    isPrinting: busyAction === 'print',
    receiptSheetItem,
    openReceiptSheet,
    closeReceiptSheet,
    printReceipt,
    isOpeningDrawer: busyAction === 'drawer',
    openDrawer,
    removeItem,
    clearAll,
    confirmExit,
    disconnect,
    scaleStatuses,
    connectScale,
    disconnectScale,
    moveItem,
    moveUp,
    moveDown,
  };
}
