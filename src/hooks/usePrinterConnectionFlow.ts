import { useCallback } from 'react';
import { strings } from '../i18n/strings';
import { selectItem, useTradeShowStore } from '../store/tradeShowStore';
import type { PrinterDescriptor } from '../types/printer';
import type { TradeShowItem } from '../types/tradeShow';
import { confirmAlert, showInfoAlert } from '../utils/alerts';
import { confirmDeviceNotInUse } from '../utils/deviceUsage';
import { getPrinterErrorMessage } from '../utils/printerErrors';
import { getModelDisplayName, matchesCatalogItem } from '../utils/printerModels';
import { usePrinter } from './usePrinter';

export interface PrinterConnectionFlow {
  item: TradeShowItem | undefined;
  isConnecting: boolean;
  /**
   * Full "pick a printer" flow from SearchViewController:
   * confirm model → check it matches the product → connect + print "Success!" → save.
   * Cash drawer rows (CD5 over USB on Android, mC-Connect Drawer) are verified without printing or
   * opening a drawer.
   * @returns `true` when the printer was connected and saved.
   */
  selectPrinter: (printer: PrinterDescriptor) => Promise<boolean>;
}

/** Connects a discovered printer to a trade-show item. */
export function usePrinterConnectionFlow(itemId: string): PrinterConnectionFlow {
  const item = useTradeShowStore(selectItem(itemId));
  const assignPrinter = useTradeShowStore(state => state.assignPrinter);
  const { connect, connectDrawer, busyAction } = usePrinter();

  const selectPrinter = useCallback(
    async (printer: PrinterDescriptor): Promise<boolean> => {
      if (!item) {
        return false;
      }
      // Drawers (CD5 over USB, mC-Connect Drawer) are verified without printing: they can't print.
      const isDrawer = item.kind === 'cashDrawer' || item.kind === 'drawerController';
      const modelName = getModelDisplayName(printer.model);
      const confirmed = await confirmAlert({
        title: strings.printerSearch.confirmTitle,
        message: isDrawer
          ? strings.printerSearch.confirmDrawerMessage(modelName)
          : strings.printerSearch.confirmMessage(modelName),
        confirmLabel: strings.common.ok,
      });
      if (!confirmed) {
        return false;
      }
      if (!matchesCatalogItem(printer.model, item.name)) {
        showInfoAlert(strings.printerSearch.mismatchTitle, strings.printerSearch.mismatchMessage);
        return false;
      }
      const { items, stations } = useTradeShowStore.getState();
      if (
        !(await confirmDeviceNotInUse(items, stations, item.id, {
          kind: 'printer',
          identifier: printer.identifier,
        }))
      ) {
        return false;
      }

      const result = isDrawer
        ? await connectDrawer(printer)
        : await connect(printer, { printConfirmation: true });
      if (!result.ok) {
        showInfoAlert(strings.alerts.connectionFailedTitle, getPrinterErrorMessage(result.error));
        return false;
      }
      assignPrinter(item.id, printer);
      return new Promise(resolve => {
        showInfoAlert(
          strings.printerSearch.successTitle,
          strings.printerSearch.successMessage,
          () => resolve(true),
        );
      });
    },
    [assignPrinter, connect, connectDrawer, item],
  );

  return { item, isConnecting: busyAction === 'connect', selectPrinter };
}
