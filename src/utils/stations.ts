import type { PrinterModelId } from '../types/printer';
import type { ConnectionStatus } from '../types/scanner';
import type { Station, StationLinkState, TradeShowEntry } from '../types/station';
import type { TradeShowItem } from '../types/tradeShow';
import { hasBuiltInDrawer, modelsForCatalogItem } from './printerModels';

/**
 * Printers with a DK (cash drawer) port. Every one drives two drawers (channels 1 and 2, the second
 * over a Y-splitter cable). The mPOP has a built-in drawer instead.
 */
const DK_PORT_MODELS: ReadonlySet<PrinterModelId> = new Set<PrinterModelId>([
  'mC_Print2',
  'mC_Print3',
  'mC_Label2',
  'mC_Label3',
  'TSP100LAN',
  'TSP100IIU_Plus',
  'TSP100ECO',
  'TSP100IIIW',
  'TSP100IIILAN',
  'TSP100IIIBI',
  'TSP100IIIU',
  'TSP100IV',
  'TSP100IV_SK',
  'TSP650II',
  'TSP700II',
  'TSP800II',
  'SP700',
  'TUP500',
]);

/** Printers that pass a USB scanner's data to the app (StarXpand input device). */
const INPUT_DEVICE_MODELS: ReadonlySet<PrinterModelId> = new Set<PrinterModelId>([
  'mC_Print2',
  'mC_Print3',
  'mPOP',
  'mC_Label2',
  'mC_Label3',
  'TSP100IV',
  'TSP100IV_SK',
]);

/**
 * Printer models for a station printer item: the paired printer's model when known, otherwise every
 * model the catalog item can be (e.g. "TSP143III" → the four TSP100III variants).
 */
function stationPrinterModels(printerItem: TradeShowItem): PrinterModelId[] {
  return printerItem.printer ? [printerItem.printer.model] : modelsForCatalogItem(printerItem.name);
}

/** A printer model with a DK port for cash drawers (channels 1 and 2). */
export function modelHasDkPort(model: PrinterModelId): boolean {
  return DK_PORT_MODELS.has(model);
}

/** A printer model that passes a plugged-in USB scanner's data to the app. */
export function modelSupportsPrinterScanner(model: PrinterModelId): boolean {
  return INPUT_DEVICE_MODELS.has(model);
}

/** The station printer has a DK port for cash drawers (channels 1 and 2). */
export function supportsDkDrawer(printerItem: TradeShowItem): boolean {
  return stationPrinterModels(printerItem).some(model => DK_PORT_MODELS.has(model));
}

/** The station printer is an mPOP (built-in drawer, no drawer product needed). */
export function hasBuiltInStationDrawer(printerItem: TradeShowItem): boolean {
  return stationPrinterModels(printerItem).some(hasBuiltInDrawer);
}

/** A scanner plugged into this printer can send scans to the app. */
export function supportsPrinterScanner(printerItem: TradeShowItem): boolean {
  return stationPrinterModels(printerItem).some(model => INPUT_DEVICE_MODELS.has(model));
}

/** Items that can be a station printer: connectable printers (not kiosks). */
export function isStationPrinterCandidate(item: TradeShowItem): boolean {
  return item.kind === 'printer';
}

/** Item ids that belong to a station. */
export function stationMemberIds(station: Station): string[] {
  return [
    station.printerItemId,
    station.drawerItemId,
    station.drawer2ItemId,
    station.scannerItemId,
  ].filter((id): id is string => id !== null);
}

/** The station an item belongs to, if any. */
export function findStationForItem(
  stations: readonly Station[],
  itemId: string,
): Station | undefined {
  return stations.find(station => stationMemberIds(station).includes(itemId));
}

/**
 * Trade Show list entries in display order: standalone rows and station cards. A station appears
 * where its first member is in `items` (members are kept next to each other).
 */
export function buildEntries(
  items: readonly TradeShowItem[],
  stations: readonly Station[],
): TradeShowEntry[] {
  const stationOf = new Map<string, Station>();
  stations.forEach(station => stationMemberIds(station).forEach(id => stationOf.set(id, station)));
  const seen = new Set<string>();
  const entries: TradeShowEntry[] = [];
  items.forEach(item => {
    const station = stationOf.get(item.id);
    if (!station) {
      entries.push({ kind: 'item', key: item.id, itemId: item.id });
    } else if (!seen.has(station.id)) {
      seen.add(station.id);
      entries.push({ kind: 'station', key: station.id, stationId: station.id });
    }
  });
  return entries;
}

/**
 * The item order produced by `entries`: each station expands to its members (printer, drawers,
 * scanner), so members stay together.
 */
export function flattenEntries(
  entries: readonly TradeShowEntry[],
  items: readonly TradeShowItem[],
  stations: readonly Station[],
): TradeShowItem[] {
  const byId = new Map(items.map(item => [item.id, item]));
  const result: TradeShowItem[] = [];
  entries.forEach(entry => {
    const ids =
      entry.kind === 'item'
        ? [entry.itemId]
        : stationMemberIds(
            stations.find(station => station.id === entry.stationId) ?? emptyStation(),
          );
    ids.forEach(id => {
      const item = byId.get(id);
      if (item) {
        result.push(item);
        byId.delete(id);
      }
    });
  });
  // Anything not covered (shouldn't happen) keeps its place at the end.
  return [...result, ...items.filter(item => byId.has(item.id))];
}

function emptyStation(): Station {
  return {
    id: '',
    name: '',
    printerItemId: '',
    drawerItemId: null,
    drawer2ItemId: null,
    scannerItemId: null,
    scannerMode: 'direct',
    autoConnect: false,
  };
}

/** Default name for a new station: "Station N" with the first unused N. */
export function nextStationName(stations: readonly Station[], prefix: string): string {
  const used = new Set(stations.map(station => station.name));
  let index = stations.length + 1;
  while (used.has(`${prefix} ${index}`)) {
    index += 1;
  }
  return `${prefix} ${index}`;
}

/**
 * Makes a station consistent with its printer: no drawers on printers without a DK port, and the
 * scanner falls back to "direct" when the printer can't pass scans through.
 */
export function normaliseStation(
  station: Station,
  printerItem: TradeShowItem | undefined,
): Station {
  if (!printerItem) {
    return station;
  }
  const dk = supportsDkDrawer(printerItem);
  return {
    ...station,
    drawerItemId: dk ? station.drawerItemId : null,
    drawer2ItemId: dk ? station.drawer2ItemId : null,
    scannerMode:
      station.scannerMode === 'printer' && !supportsPrinterScanner(printerItem)
        ? 'direct'
        : station.scannerMode,
  };
}

/** Scanner status for a station scanner in "via printer" mode, from the station's link state. */
export function printerScannerStatus(state: StationLinkState): ConnectionStatus {
  switch (state.status) {
    case 'connected':
      return state.inputDeviceConnected === false ? 'DISCONNECTED' : 'CONNECTED';
    case 'connecting':
    case 'reconnecting':
      return 'CONNECTING';
    default:
      return 'DISCONNECTED';
  }
}

/** True when a station routes this scanner item through its printer. */
export function isPrinterScanner(station: Station | undefined, itemId: string): boolean {
  return station?.scannerItemId === itemId && station.scannerMode === 'printer';
}
