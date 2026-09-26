import { isReceiptPrinterType } from '../data/catalog';
import { strings } from '../i18n/strings';
import type { ScaleLinkStatus } from '../types/scale';
import type { ConnectionStatus } from '../types/scanner';
import type { TradeShowItem } from '../types/tradeShow';
import { hasDirectDrawerSupport, supportsDirectDrawerConnection } from './printerModels';
import { scannerPlatformNote, supportsScannerConnection } from './scannerModels';

/** Everything a trade-show row needs to render, derived from the item (no logic in JSX). */
export interface TradeShowRowPresentation {
  typeLabel: string;
  isConnected: boolean;
  connectionLabel: string;
  /** Colour of the connection label: green, grey (connecting), red. */
  connectionTone: 'connected' | 'pending' | 'disconnected';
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
  /** Scale rows (v2): "Scale Output" button, enabled once a scale is paired. */
  showScaleOutputButton: boolean;
  scaleOutputEnabled: boolean;
  /** Scanner rows (v2): "Scanner Output" button, enabled only while the scanner is connected. */
  showScannerOutputButton: boolean;
  scannerOutputEnabled: boolean;
  /** Extra line under the name, e.g. how to open a CD5 on iPad; `null` for none. */
  note: string | null;
}

/**
 * Derives row UI state. Mirrors `TradeShowMainTableViewCell.configureCell`:
 * scanners show product info only (connectivity deferred); kiosk printers keep the
 * disabled Connect button from the Swift app. Cash drawers with a standalone SDK model (CD5) get
 * Connect + Open Drawer on Android, where StarXpand reaches them over USB; on iOS they show a note
 * that the drawer opens through a printer.
 *
 * Scales (v2) get Connect/Disconnect + Scale Output; their connection is held for the session.
 *
 * @param platform `Platform.OS` (passed in so this stays a pure, testable function).
 * @param scalesSupported Whether StarMgsIO works on this device (`ScaleService.isSupported()`).
 * @param scaleStatus Connection status of the item's paired scale (`ScaleConnectionManager`).
 * @param scannerStatus Status of the item's paired scanner (DISCONNECTED unless it is the active one).
 */
export function getTradeShowRowPresentation(
  item: TradeShowItem,
  platform: string,
  scalesSupported = true,
  scaleStatus: ScaleLinkStatus = 'idle',
  scannerStatus: ConnectionStatus = 'DISCONNECTED',
): TradeShowRowPresentation {
  if (item.kind === 'scale') {
    return getScaleRowPresentation(item, scalesSupported, scaleStatus);
  }
  if (item.kind === 'scanner') {
    return getScannerRowPresentation(item, platform, scannerStatus);
  }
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
    connectionTone: isConnected ? 'connected' : 'disconnected',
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
    showDeferredNote: false,
    showConnectionInfo: isPrinter || isDirectDrawer,
    showOpenDrawerButton: isDirectDrawer,
    openDrawerEnabled: isDirectDrawer && isConnected,
    showScaleOutputButton: false,
    scaleOutputEnabled: false,
    showScannerOutputButton: false,
    scannerOutputEnabled: false,
    note:
      item.kind === 'cashDrawer' && !isDirectDrawer && hasDirectDrawerSupport(item.name)
        ? strings.tradeShow.drawerViaPrinterNote
        : null,
  };
}

const SCALE_STATUS_LABELS: Record<ScaleLinkStatus, string> = {
  idle: strings.tradeShow.disconnected,
  connecting: strings.tradeShow.connecting,
  connected: strings.tradeShow.connected,
  reconnecting: strings.tradeShow.reconnecting,
  disconnected: strings.tradeShow.disconnected,
  failed: strings.tradeShow.disconnected,
};

/**
 * Scale rows. Unpaired: Connect opens the scale search. Paired: Connect / Disconnect toggles the held
 * connection (Disconnect keeps the pairing); Scale Output is enabled only while connected.
 */
function getScaleRowPresentation(
  item: TradeShowItem,
  scalesSupported: boolean,
  status: ScaleLinkStatus,
): TradeShowRowPresentation {
  const isPaired = scalesSupported && item.scale !== null;
  const isActive =
    isPaired && (status === 'connected' || status === 'connecting' || status === 'reconnecting');
  return {
    typeLabel: item.type,
    isConnected: isActive,
    connectionLabel: isPaired ? SCALE_STATUS_LABELS[status] : strings.tradeShow.notPaired,
    connectionTone:
      isPaired && status === 'connected' ? 'connected' : isActive ? 'pending' : 'disconnected',
    macLabel: null,
    showBluetoothBadge:
      isPaired && status === 'connected' && item.scale?.interfaceType === 'bluetoothLE',
    showConnectButton: scalesSupported,
    connectEnabled: scalesSupported,
    connectLabel: isActive ? strings.tradeShow.disconnect : strings.tradeShow.connect,
    showPrintButton: false,
    printEnabled: false,
    showStatusButton: false,
    statusEnabled: false,
    showDeferredNote: false,
    showConnectionInfo: scalesSupported,
    showOpenDrawerButton: false,
    openDrawerEnabled: false,
    showScaleOutputButton: scalesSupported,
    // Only when there is live weight to show (disabled while connecting/reconnecting/disconnected).
    scaleOutputEnabled: isPaired && status === 'connected',
    showScannerOutputButton: false,
    scannerOutputEnabled: false,
    note: scalesSupported ? null : strings.tradeShow.scalesNeedAndroid9,
  };
}

const SCANNER_STATUS_LABELS: Record<ConnectionStatus, string> = {
  DISCONNECTED: strings.tradeShow.disconnected,
  SCANNING: strings.tradeShow.connecting,
  CONNECTING: strings.tradeShow.connecting,
  CONNECTED: strings.tradeShow.connected,
  ERROR: strings.tradeShow.disconnected,
};

/**
 * Scanner rows. Connectable models only (iOS: BSH-32B over BLE; Android: every scanner over USB);
 * others show where they connect instead. Unpaired: Connect opens pairing. Paired: Connect /
 * Disconnect (pairing kept); Scanner Output is enabled only while connected.
 */
function getScannerRowPresentation(
  item: TradeShowItem,
  platform: string,
  status: ConnectionStatus,
): TradeShowRowPresentation {
  const supported = supportsScannerConnection(item.name, platform);
  const isPaired = supported && item.scanner !== null;
  const isActive = isPaired && (status === 'CONNECTED' || status === 'CONNECTING');
  return {
    typeLabel: item.type,
    isConnected: isActive,
    connectionLabel: isPaired ? SCANNER_STATUS_LABELS[status] : strings.tradeShow.notPaired,
    connectionTone:
      isPaired && status === 'CONNECTED' ? 'connected' : isActive ? 'pending' : 'disconnected',
    macLabel: null,
    showBluetoothBadge: isPaired && status === 'CONNECTED' && item.scanner?.connectionType === 'BLE',
    showConnectButton: supported,
    connectEnabled: supported,
    connectLabel: isActive ? strings.tradeShow.disconnect : strings.tradeShow.connect,
    showPrintButton: false,
    printEnabled: false,
    showStatusButton: false,
    statusEnabled: false,
    showDeferredNote: false,
    showConnectionInfo: supported,
    showOpenDrawerButton: false,
    openDrawerEnabled: false,
    showScaleOutputButton: false,
    scaleOutputEnabled: false,
    showScannerOutputButton: supported,
    scannerOutputEnabled: isPaired && status === 'CONNECTED',
    note: scannerPlatformNote(item.name, platform),
  };
}
