import { useCallback, useMemo } from 'react';
import { strings } from '../i18n/strings';
import { selectItem, useTradeShowStore } from '../store/tradeShowStore';
import type { DrawerChannel } from '../types/printer';
import type { TradeShowItem } from '../types/tradeShow';
import { showInfoAlert } from '../utils/alerts';
import { getPrinterErrorMessage } from '../utils/printerErrors';
import { hasBuiltInDrawer } from '../utils/printerModels';
import { buildStatusRows, type StatusRowModel } from '../utils/statusRows';
import { usePrinter } from './usePrinter';
import { usePrinterStatus, type PrinterConnectionState } from './usePrinterStatus';

export interface DeviceStatusViewModel {
  item: TradeShowItem | undefined;
  connection: PrinterConnectionState;
  rows: StatusRowModel[];
  canTriggerDevice1: boolean;
  canTriggerDevice2: boolean;
  isTriggering: boolean;
  triggerDevice: (channel: DrawerChannel) => Promise<void>;
}

/**
 * Device Status screen logic: 5-second status polling, status rows and external-device triggers
 * (DeviceStatusViewController).
 */
export function useDeviceStatus(itemId: string): DeviceStatusViewModel {
  const item = useTradeShowStore(selectItem(itemId));
  const printer = item?.printer ?? null;
  const { connection, status } = usePrinterStatus(printer);
  const { openDrawer, busyAction } = usePrinter();

  const rows = useMemo(() => (status ? buildStatusRows(status) : []), [status]);
  const isOnline = connection === 'online';
  const builtInDrawer = printer ? hasBuiltInDrawer(printer.model) : false;

  const triggerDevice = useCallback(
    async (channel: DrawerChannel) => {
      if (!printer) {
        return;
      }
      const result = await openDrawer(printer, channel);
      if (!result.ok) {
        showInfoAlert(strings.alerts.drawerFailedTitle, getPrinterErrorMessage(result.error));
      }
    },
    [openDrawer, printer],
  );

  return {
    item,
    connection,
    rows,
    canTriggerDevice1: isOnline && (builtInDrawer || status?.externalDevice1Connected === true),
    canTriggerDevice2: isOnline && status?.externalDevice2Connected === true,
    isTriggering: busyAction === 'drawer',
    triggerDevice,
  };
}
