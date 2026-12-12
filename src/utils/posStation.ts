import { strings } from '../i18n/strings';
import type { DrawerChannel, PrinterDescriptor } from '../types/printer';
import type { PosDrawer, PosScanner, PosStation } from '../types/pos';
import type { ConnectionStatus } from '../types/scanner';
import type { StationLinkState, StationLinkStatus } from '../types/station';
import { getInterfaceLabel, getModelDisplayName, hasBuiltInDrawer } from './printerModels';
import { modelHasDkPort, modelSupportsPrinterScanner } from './stations';

/**
 * POS station rules and status text (v2.5). Pure, so the shop and settings screens only render.
 */

/** Drawer options the POS printer offers. */
export interface PosDrawerOptions {
  /** DK port (channels 1–2). */
  dkPort: boolean;
  /** mPOP: the drawer is built in (channel 1). */
  builtIn: boolean;
}

export function posDrawerOptions(printer: PrinterDescriptor | null): PosDrawerOptions {
  return {
    dkPort: printer !== null && modelHasDkPort(printer.model),
    builtIn: printer !== null && hasBuiltInDrawer(printer.model),
  };
}

/** The scanner can be plugged into the POS printer. */
export function posPrinterScannerSupported(printer: PrinterDescriptor | null): boolean {
  return printer !== null && modelSupportsPrinterScanner(printer.model);
}

/**
 * The drawer the station actually uses, given its printer: a printer drawer needs a DK port or the
 * mPOP's built-in drawer (channel 1 only); a controller needs to be paired.
 */
export function effectivePosDrawer(station: PosStation): PosDrawer {
  const { drawer, printer } = station;
  if (drawer.kind === 'printer') {
    const options = posDrawerOptions(printer);
    if (options.builtIn) {
      return { kind: 'printer', channel: 1 };
    }
    return options.dkPort ? drawer : { kind: 'none' };
  }
  if (drawer.kind === 'controller' && !drawer.device) {
    return { kind: 'none' };
  }
  return drawer;
}

/** The scanner the station actually uses ("via printer" needs a printer that passes scans). */
export function effectivePosScanner(station: PosStation): PosScanner {
  const { scanner, printer } = station;
  if (scanner.mode === 'printer' && !posPrinterScannerSupported(printer)) {
    return { mode: 'none' };
  }
  if (scanner.mode === 'direct' && !scanner.device) {
    return { mode: 'none' };
  }
  return scanner;
}

/** Drawer open/closed from the held links: `null` when unknown. */
export function posDrawerOpen(
  drawer: PosDrawer,
  printerLink: StationLinkState,
  drawerLink: StationLinkState,
): boolean | null {
  if (drawer.kind === 'printer') {
    if (printerLink.status !== 'connected') {
      return null;
    }
    return drawer.channel === 1 ? printerLink.drawerOpen : printerLink.drawer2Open;
  }
  if (drawer.kind === 'controller') {
    if (drawerLink.status !== 'connected') {
      return null;
    }
    return drawerLink.drawerPorts[drawer.channel - 1]?.open ?? null;
  }
  return null;
}

export type PosTone = 'connected' | 'pending' | 'disconnected' | 'neutral';

export interface PosDeviceLine {
  label: string;
  detail: string;
  tone: PosTone;
}

const LINK_LABELS: Record<StationLinkStatus, string> = {
  idle: strings.tradeShow.disconnected,
  connecting: strings.tradeShow.connecting,
  connected: strings.tradeShow.connected,
  reconnecting: strings.tradeShow.reconnecting,
  disconnected: strings.tradeShow.disconnected,
  failed: strings.tradeShow.disconnected,
};

function linkTone(status: StationLinkStatus): PosTone {
  if (status === 'connected') {
    return 'connected';
  }
  return status === 'connecting' || status === 'reconnecting' ? 'pending' : 'disconnected';
}

export function isLinkActive(status: StationLinkStatus): boolean {
  return status === 'connected' || status === 'connecting' || status === 'reconnecting';
}

function printerName(printer: PrinterDescriptor): string {
  return `${getModelDisplayName(printer.model)} · ${getInterfaceLabel(printer.interfaceType)}`;
}

/** One status line per POS device, for the shop header and the settings screen. */
export function posDeviceLines(
  station: PosStation,
  printerLink: StationLinkState,
  drawerLink: StationLinkState,
  scannerStatus: ConnectionStatus,
): { printer: PosDeviceLine; drawer: PosDeviceLine; scanner: PosDeviceLine } {
  const t = strings.pos;
  const printer: PosDeviceLine = station.printer
    ? {
        label: printerName(station.printer),
        detail: LINK_LABELS[printerLink.status],
        tone: linkTone(printerLink.status),
      }
    : { label: t.noPrinter, detail: t.notSetUp, tone: 'neutral' };

  const drawer = effectivePosDrawer(station);
  const open = posDrawerOpen(drawer, printerLink, drawerLink);
  const openText =
    open === null ? null : open ? strings.stations.drawerOpen : strings.stations.drawerClosed;
  let drawerLine: PosDeviceLine;
  if (drawer.kind === 'none') {
    drawerLine = { label: t.noDrawer, detail: t.notSetUp, tone: 'neutral' };
  } else if (drawer.kind === 'printer') {
    const builtIn = posDrawerOptions(station.printer).builtIn;
    drawerLine = {
      label: builtIn ? strings.stations.builtInDrawer : t.dkDrawer(drawer.channel),
      detail: openText ?? LINK_LABELS[printerLink.status],
      tone: openText ? (open ? 'pending' : 'connected') : linkTone(printerLink.status),
    };
  } else {
    drawerLine = {
      label: t.controllerDrawer(drawer.channel),
      detail: openText ?? LINK_LABELS[drawerLink.status],
      tone: openText ? (open ? 'pending' : 'connected') : linkTone(drawerLink.status),
    };
  }

  const scanner = effectivePosScanner(station);
  let scannerLine: PosDeviceLine;
  if (scanner.mode === 'none') {
    scannerLine = { label: t.noScanner, detail: t.notSetUp, tone: 'neutral' };
  } else if (scanner.mode === 'printer') {
    const unplugged =
      printerLink.status === 'connected' && printerLink.inputDeviceConnected === false;
    scannerLine = {
      label: t.scannerViaPrinter,
      detail: unplugged ? t.plugScanner : LINK_LABELS[printerLink.status],
      tone: unplugged ? 'disconnected' : linkTone(printerLink.status),
    };
  } else {
    const connected = scannerStatus === 'CONNECTED';
    const pending = scannerStatus === 'CONNECTING' || scannerStatus === 'SCANNING';
    scannerLine = {
      label: scanner.device?.name ?? t.scannerDirect,
      detail: connected
        ? strings.tradeShow.connected
        : pending
        ? strings.tradeShow.connecting
        : strings.tradeShow.disconnected,
      tone: connected ? 'connected' : pending ? 'pending' : 'disconnected',
    };
  }
  return { printer, drawer: drawerLine, scanner: scannerLine };
}

/** Channels offered for the drawer on this station. */
export function posDrawerChannels(drawer: PosDrawer): DrawerChannel[] {
  return drawer.kind === 'controller' ? [1, 2, 3, 4] : [1, 2];
}
