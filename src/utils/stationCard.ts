import { strings } from '../i18n/strings';
import type { DrawerChannel } from '../types/printer';
import type { ConnectionStatus } from '../types/scanner';
import type { Station, StationLinkState, StationLinkStatus } from '../types/station';
import type { TradeShowItem } from '../types/tradeShow';
import { getInterfaceLabel } from './printerModels';
import { supportsScannerConnection } from './scannerModels';
import { hasBuiltInStationDrawer, printerScannerStatus } from './stations';

export type Tone = 'connected' | 'pending' | 'disconnected' | 'neutral';

export interface StationPrinterLine {
  item: TradeShowItem;
  /** "LAN · MAC 00:11:…", "Bluetooth", or "Not paired". */
  detail: string;
  isPaired: boolean;
  /** Test Print / Status: only while the station is connected (over the held link). */
  actionsEnabled: boolean;
}

export interface StationDrawerLine {
  /** The drawer product, or `null` for the mPOP's built-in drawer. */
  item: TradeShowItem | null;
  /** Drawer channel its Open button fires. */
  channel: DrawerChannel;
  name: string;
  /**
   * "DK port · Channel 1 · Closed", "Built-in · Open", …; the state part only while connected and
   * reported by the printer (channel 2 needs detailed drawer status).
   */
  detail: string;
  tone: Tone;
  openEnabled: boolean;
}

export interface StationScannerLine {
  item: TradeShowItem;
  viaPrinter: boolean;
  detail: string;
  tone: Tone;
  outputEnabled: boolean;
  /** Direct scanner not paired yet: the line offers "Pair". */
  needsPairing: boolean;
  /** Direct scanner that can't connect on this platform (e.g. USB-only scanner on iPad). */
  unsupported: boolean;
}

export interface StationCardPresentation {
  statusLabel: string;
  statusTone: Tone;
  /** Connected / connecting / reconnecting: the header button disconnects. */
  isActive: boolean;
  connectLabel: string;
  printer: StationPrinterLine | null;
  /** Cash drawers in channel order (0–2 lines). */
  drawers: StationDrawerLine[];
  scanner: StationScannerLine | null;
}

const STATUS_LABELS: Record<StationLinkStatus, string> = {
  idle: strings.tradeShow.disconnected,
  connecting: strings.tradeShow.connecting,
  connected: strings.tradeShow.connected,
  reconnecting: strings.tradeShow.reconnecting,
  disconnected: strings.tradeShow.disconnected,
  failed: strings.tradeShow.disconnected,
};

const SCANNER_STATUS_LABELS: Record<ConnectionStatus, string> = {
  DISCONNECTED: strings.tradeShow.disconnected,
  SCANNING: strings.tradeShow.connecting,
  CONNECTING: strings.tradeShow.connecting,
  CONNECTED: strings.tradeShow.connected,
  ERROR: strings.tradeShow.disconnected,
};

const SCANNER_TONES: Record<ConnectionStatus, Tone> = {
  CONNECTED: 'connected',
  CONNECTING: 'pending',
  SCANNING: 'pending',
  DISCONNECTED: 'disconnected',
  ERROR: 'disconnected',
};

/**
 * Everything a station card renders, derived from the station, its products and live state (pure,
 * so it is unit-tested without React).
 *
 * @param directScannerStatus Status of the station's scanner when it uses its own connection.
 */
export function getStationCardPresentation(
  station: Station,
  items: readonly TradeShowItem[],
  state: StationLinkState,
  directScannerStatus: ConnectionStatus,
  platform: string,
): StationCardPresentation {
  const byId = new Map(items.map(item => [item.id, item]));
  const printerItem = byId.get(station.printerItemId) ?? null;
  const connected = state.status === 'connected';
  const isActive =
    state.status === 'connected' ||
    state.status === 'connecting' ||
    state.status === 'reconnecting';
  const isPaired = printerItem?.printer != null;

  const printer: StationPrinterLine | null = printerItem
    ? {
        item: printerItem,
        detail: printerItem.printer
          ? [
              getInterfaceLabel(printerItem.printer.interfaceType),
              printerItem.printer.macAddress
                ? strings.tradeShow.mac(printerItem.printer.macAddress)
                : null,
            ]
              .filter(Boolean)
              .join(' · ')
          : strings.stations.printerNotPaired,
        isPaired,
        // Everything goes through the held connection: only while the station is connected.
        actionsEnabled: connected,
      }
    : null;

  const drawerStateLabel = (open: boolean | null): string | null =>
    connected && open !== null
      ? open
        ? strings.stations.drawerOpen
        : strings.stations.drawerClosed
      : null;
  const drawerLine = (
    item: TradeShowItem | null,
    channel: DrawerChannel,
    open: boolean | null,
    builtIn: boolean,
  ): StationDrawerLine => {
    const stateLabel = drawerStateLabel(open);
    return {
      item,
      channel,
      name: item?.name ?? strings.stations.builtInDrawer,
      detail: [builtIn ? strings.stations.builtIn : strings.stations.dkChannel(channel), stateLabel]
        .filter(Boolean)
        .join(' · '),
      tone: stateLabel === null ? 'neutral' : open ? 'pending' : 'connected',
      openEnabled: connected,
    };
  };
  const builtIn = printerItem !== null && hasBuiltInStationDrawer(printerItem);
  const drawerItem = station.drawerItemId ? byId.get(station.drawerItemId) ?? null : null;
  const drawer2Item = station.drawer2ItemId ? byId.get(station.drawer2ItemId) ?? null : null;
  const drawers: StationDrawerLine[] = [];
  if (drawerItem || builtIn) {
    drawers.push(drawerLine(drawerItem, 1, state.drawerOpen, builtIn && !drawerItem));
  }
  if (drawer2Item) {
    drawers.push(drawerLine(drawer2Item, 2, state.drawer2Open, false));
  }

  const scannerItem = station.scannerItemId ? byId.get(station.scannerItemId) ?? null : null;
  let scanner: StationScannerLine | null = null;
  if (scannerItem) {
    const viaPrinter = station.scannerMode === 'printer';
    const unsupported = !viaPrinter && !supportsScannerConnection(scannerItem.name, platform);
    const needsPairing = !viaPrinter && !unsupported && scannerItem.scanner === null;
    const status = viaPrinter ? printerScannerStatus(state) : directScannerStatus;
    let detail: string;
    if (viaPrinter) {
      if (connected && state.inputDeviceConnected === false) {
        detail = strings.stations.scannerNotPlugged;
      } else if (isActive) {
        detail = `${strings.stations.viaPrinter} · ${STATUS_LABELS[state.status]}`;
      } else {
        detail = `${strings.stations.viaPrinter} · ${strings.stations.connectStation}`;
      }
    } else if (unsupported) {
      detail = strings.tradeShow.scannerOnAndroid;
    } else if (needsPairing) {
      detail = `${strings.stations.direct} · ${strings.tradeShow.notPaired}`;
    } else {
      detail = `${strings.stations.direct} · ${SCANNER_STATUS_LABELS[status]}`;
    }
    scanner = {
      item: scannerItem,
      viaPrinter,
      detail,
      tone:
        needsPairing || unsupported || (viaPrinter && !isActive)
          ? 'neutral'
          : SCANNER_TONES[status],
      outputEnabled: status === 'CONNECTED',
      needsPairing,
      unsupported,
    };
  }

  return {
    statusLabel: isPaired ? STATUS_LABELS[state.status] : strings.stations.printerNotPaired,
    statusTone: connected ? 'connected' : isActive ? 'pending' : 'disconnected',
    isActive,
    connectLabel: isActive ? strings.tradeShow.disconnect : strings.tradeShow.connect,
    printer,
    drawers,
    scanner,
  };
}
