import { isReceiptPrinterType } from '../data/catalog';
import { strings } from '../i18n/strings';
import type { TradeShowItem } from '../types/tradeShow';
import { hasDirectDrawerSupport, supportsDirectDrawerConnection } from './printerModels';

/** Everything a trade-show row needs to render, derived from the item (no logic in JSX). */
export interface TradeShowRowPresentation {
  typeLabel: string;
  isConnected: boolean;
  connectionLabel: string;
  /** "MAC: …" for LAN printers, otherwise `null`. */
  macLabel: string | null;
  /** Show the Bluetooth badge (connected over Bluetooth / BLE). */
  showBluetoothBadge: boolean;
  showConnectButton: boolean;
  connectEnabled: boolean;
  connectLabel: string;
  showPrintButton: boolean;
  printEnabled: boolean;
  showStatusButton: boolean;
  statusEnabled: boolean;
  /** Scales and scanners: connectivity deferred to v2. */
  showDeferredNote: boolean;
  /** Printers and directly connected drawers: the row shows connection info at all. */
  showConnectionInfo: boolean;
  /** Standalone cash drawer (CD5 over USB, Android): "Open Drawer" button. */
  showOpenDrawerButton: boolean;
  openDrawerEnabled: boolean;
  /** Extra line under the name, e.g. how to open a CD5 on iPad; `null` for none. */
  note: string | null;
}

/**
 * Derives row UI state. Mirrors `TradeShowMainTableViewCell.configureCell` with the v1 scope:
 * scales/scanners show product info only (connectivity deferred to v2); kiosk printers keep the
 * disabled Connect button from the Swift app. Cash drawers with a standalone SDK model (CD5) get
 * Connect + Open Drawer on Android, where StarXpand reaches them over USB; on iOS they show a note
 * that the drawer opens through a printer.
 *
 * @param platform `Platform.OS` (passed in so this stays a pure, testable function).
 */
export function getTradeShowRowPresentation(
  item: TradeShowItem,
  platform: string,
): TradeShowRowPresentation {
  const isPrinter = item.kind === 'printer' || item.kind === 'kioskPrinter';
  const isDirectDrawer =
    item.kind === 'cashDrawer' && supportsDirectDrawerConnection(item.name, platform);
  const isConnected = (isPrinter || isDirectDrawer) && item.printer !== null;
  const printer = item.printer;

  let typeLabel = item.type;
  if (item.name.toLowerCase().includes('mpop')) {
    typeLabel = strings.tradeShow.printerAndDrawer;
  } else if (isReceiptPrinterType(item.type)) {
    typeLabel = `${item.type} ${strings.tradeShow.printerTypeSuffix}`;
  }

  return {
    typeLabel,
    isConnected,
    connectionLabel: isConnected ? strings.tradeShow.connected : strings.tradeShow.disconnected,
    macLabel: printer?.macAddress ? strings.tradeShow.mac(printer.macAddress) : null,
    showBluetoothBadge:
      isConnected &&
      (printer?.interfaceType === 'bluetooth' || printer?.interfaceType === 'bluetoothLE'),
    showConnectButton: isPrinter || isDirectDrawer,
    connectEnabled: item.kind === 'printer' || isDirectDrawer,
    connectLabel: isConnected ? strings.tradeShow.disconnect : strings.tradeShow.connect,
    showPrintButton: isPrinter,
    printEnabled: isConnected,
    showStatusButton: isPrinter,
    statusEnabled: isConnected,
    showDeferredNote: item.kind === 'scale' || item.kind === 'scanner',
    showConnectionInfo: isPrinter || isDirectDrawer,
    showOpenDrawerButton: isDirectDrawer,
    openDrawerEnabled: isDirectDrawer && isConnected,
    note:
      item.kind === 'cashDrawer' && !isDirectDrawer && hasDirectDrawerSupport(item.name)
        ? strings.tradeShow.drawerViaPrinterNote
        : null,
  };
}
