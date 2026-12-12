import { useCallback } from 'react';
import { strings } from '../i18n/strings';
import { usePosStore } from '../store/posStore';
import type { PrinterDescriptor } from '../types/printer';
import type { PosDeviceSlot } from '../types/pos';
import { confirmAlert, showInfoAlert } from '../utils/alerts';
import { getPrinterErrorMessage } from '../utils/printerErrors';
import { getModelDisplayName, isStandaloneDrawerModel } from '../utils/printerModels';
import { usePrinter } from './usePrinter';

export interface PosDeviceFlow {
  isConnecting: boolean;
  /**
   * Same steps as a Trade Show row (confirm the model → check it fits the slot → connect → save),
   * for the POS station: the receipt printer prints "Success!", an mC-Connect Drawer is only opened
   * and closed. `true` when the device was saved.
   */
  selectPrinter: (printer: PrinterDescriptor) => Promise<boolean>;
}

/** A discovered device suits the POS slot: a printer (not a drawer), or an mC-Connect Drawer. */
export function fitsPosSlot(slot: PosDeviceSlot, printer: PrinterDescriptor): boolean {
  if (slot === 'drawerController') {
    return printer.model === 'mC_Connect_Drawer';
  }
  return (
    printer.model !== 'Unknown' &&
    printer.model !== 'mC_Connect_Drawer' &&
    !isStandaloneDrawerModel(printer.model)
  );
}

/** Connects a discovered device to the POS station (v2.5). Inactive when `slot` is undefined. */
export function usePosDeviceFlow(slot: PosDeviceSlot | undefined): PosDeviceFlow {
  const setPrinter = usePosStore(state => state.setPrinter);
  const setDrawerController = usePosStore(state => state.setDrawerController);
  const { connect, connectDrawer, busyAction } = usePrinter();

  const selectPrinter = useCallback(
    async (printer: PrinterDescriptor): Promise<boolean> => {
      if (!slot) {
        return false;
      }
      const isDrawer = slot === 'drawerController';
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
      if (!fitsPosSlot(slot, printer)) {
        showInfoAlert(
          strings.printerSearch.mismatchTitle,
          isDrawer ? strings.pos.controllerRequired : strings.pos.printerRequired,
        );
        return false;
      }
      const result = isDrawer
        ? await connectDrawer(printer)
        : await connect(printer, { printConfirmation: true });
      if (!result.ok) {
        showInfoAlert(strings.alerts.connectionFailedTitle, getPrinterErrorMessage(result.error));
        return false;
      }
      if (isDrawer) {
        setDrawerController(printer);
      } else {
        setPrinter(printer);
      }
      return new Promise(resolve => {
        showInfoAlert(
          strings.printerSearch.successTitle,
          strings.printerSearch.successMessage,
          () => resolve(true),
        );
      });
    },
    [connect, connectDrawer, setDrawerController, setPrinter, slot],
  );

  return { isConnecting: busyAction === 'connect', selectPrinter };
}
