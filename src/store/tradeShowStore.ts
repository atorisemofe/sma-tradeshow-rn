import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { appConfig } from '../config/appConfig';
import { getProductById } from '../data/catalog';
import { persistStorage } from '../services/storage';
import type { CatalogEntry } from '../types/catalog';
import type { PrinterDescriptor } from '../types/printer';
import type { ScaleDescriptor } from '../types/scale';
import type { ScannerDevice } from '../types/scanner';
import type { Station } from '../types/station';
import type { TradeShowItem } from '../types/tradeShow';
import { moveItem } from '../utils/reorder';
import { buildEntries, flattenEntries, stationMemberIds } from '../utils/stations';

interface TradeShowState {
  /** Products added to the trade-show list, in display order. */
  items: TradeShowItem[];
  /** Stations (v2.2): printer + drawer + scanner groups. Members are items of `items`. */
  stations: Station[];
  /** True once persisted state has been loaded from storage. */
  hasHydrated: boolean;

  /**
   * Adds a new row for a product (a product can be in the list several times, v2.2).
   * @returns The new item's id.
   */
  addProduct: (product: CatalogEntry) => string;
  /** Removes an item (and its printer connection). */
  removeItem: (itemId: string) => void;
  /** Removes every item (Clear, and Exit Trade Show mode). */
  clearAll: () => void;
  /** Moves an item from one index to another (drag handles). */
  moveItem: (from: number, to: number) => void;
  /** Moves an item one position up (edit mode). */
  moveItemUp: (itemId: string) => void;
  /** Moves an item one position down (edit mode). */
  moveItemDown: (itemId: string) => void;
  /** Stores the printer a product is connected to. */
  assignPrinter: (itemId: string, printer: PrinterDescriptor) => void;
  /** Forgets the printer connection of an item. */
  disconnectPrinter: (itemId: string) => void;
  /** Stores the scale paired with a product (v2). */
  assignScale: (itemId: string, scale: ScaleDescriptor) => void;
  /** Forgets the scale paired with an item. */
  forgetScale: (itemId: string) => void;
  /** Turns auto-connect for an item's paired scale on/off (Disconnect keeps the pairing). */
  setScaleAutoConnect: (itemId: string, autoConnect: boolean) => void;
  /** Stores the barcode scanner paired with a product (v2); turns auto-connect on. */
  assignScanner: (itemId: string, scanner: ScannerDevice) => void;
  /** Forgets the scanner paired with an item. */
  forgetScanner: (itemId: string) => void;
  /** Turns auto-connect for an item's paired scanner on/off (Disconnect keeps the pairing). */
  setScannerAutoConnect: (itemId: string, autoConnect: boolean) => void;
  /** Turns auto-connect for an mC-Connect Drawer row on/off (Disconnect keeps the pairing). */
  setDrawerAutoConnect: (itemId: string, autoConnect: boolean) => void;
  /**
   * Creates or updates a station. `changes.newItems` (products picked from the catalog in the
   * editor) are added first; `changes.removeItemIds` (products the station no longer uses) are
   * removed. Its products leave any other station (a station that loses its printer is deleted)
   * and are placed next to each other in the list.
   */
  saveStation: (
    station: Station,
    changes?: { newItems?: TradeShowItem[]; removeItemIds?: string[] },
  ) => void;
  /** Deletes a station together with its products (they belong to the station). */
  deleteStation: (stationId: string) => void;
  /** Turns a station's auto-connect on/off (Disconnect keeps the printer pairing). */
  setStationAutoConnect: (stationId: string, autoConnect: boolean) => void;
  /** Moves a list entry (row or station card) from one index to another. */
  moveEntry: (from: number, to: number) => void;
  /** Moves an entry (item id or station id) one position up / down (edit mode). */
  moveEntryUp: (key: string) => void;
  moveEntryDown: (key: string) => void;
  setHasHydrated: (hydrated: boolean) => void;
}

/** Stations after removing `itemId` from the list: a station without its printer is deleted. */
function stationsWithoutItem(stations: readonly Station[], itemId: string): Station[] {
  return stations
    .filter(station => station.printerItemId !== itemId)
    .map(station => ({
      ...station,
      drawerItemId: station.drawerItemId === itemId ? null : station.drawerItemId,
      drawer2ItemId: station.drawer2ItemId === itemId ? null : station.drawer2ItemId,
      scannerItemId: station.scannerItemId === itemId ? null : station.scannerItemId,
    }));
}

/**
 * A new, unpaired trade-show item for `product` with an id unused in `takenIds`. The first copy of a
 * product keeps the product id (so lists saved before v2.2 keep their ids); later copies get
 * "<productId>#2", "#3", …
 */
export function createTradeShowItem(
  product: CatalogEntry,
  takenIds: ReadonlySet<string>,
): TradeShowItem {
  let id = product.id;
  for (let copy = 2; takenIds.has(id); copy += 1) {
    id = `${product.id}#${copy}`;
  }
  return toItem(product, id);
}

function toItem(product: CatalogEntry, id: string): TradeShowItem {
  return {
    id,
    productId: product.id,
    category: product.category,
    kind: product.kind,
    name: product.item,
    type: product.type,
    image: product.image,
    printer: null,
    scale: null,
    scaleAutoConnect: false,
    scanner: null,
    scannerAutoConnect: false,
    drawerAutoConnect: false,
  };
}

/**
 * Trade-show list state, persisted to AsyncStorage.
 * Replaces the Swift app's `savedItems`/`savedItemsType`/`savedItemsImage`/`currentlySavedPorts`
 * UserDefaults keys and the global `currentPorts` array.
 */
export const useTradeShowStore = create<TradeShowState>()(
  persist(
    (set, get) => ({
      items: [],
      stations: [],
      hasHydrated: false,

      addProduct: product => {
        const item = createTradeShowItem(product, new Set(get().items.map(entry => entry.id)));
        set(state => ({ items: [...state.items, item] }));
        return item.id;
      },

      removeItem: itemId =>
        set(state => ({
          items: state.items.filter(item => item.id !== itemId),
          stations: stationsWithoutItem(state.stations, itemId),
        })),

      clearAll: () => set({ items: [], stations: [] }),

      moveItem: (from, to) => set(state => ({ items: moveItem(state.items, from, to) })),

      moveItemUp: itemId => {
        const index = get().items.findIndex(item => item.id === itemId);
        if (index > 0) {
          get().moveItem(index, index - 1);
        }
      },

      moveItemDown: itemId => {
        const { items } = get();
        const index = items.findIndex(item => item.id === itemId);
        if (index >= 0 && index < items.length - 1) {
          get().moveItem(index, index + 1);
        }
      },

      assignPrinter: (itemId, printer) =>
        set(state => ({
          items: state.items.map(item =>
            item.id === itemId
              ? {
                  ...item,
                  printer,
                  // A newly paired mC-Connect Drawer connects (and stays connected) right away.
                  drawerAutoConnect:
                    item.kind === 'drawerController' ? true : item.drawerAutoConnect,
                }
              : item,
          ),
        })),

      disconnectPrinter: itemId =>
        set(state => ({
          items: state.items.map(item => (item.id === itemId ? { ...item, printer: null } : item)),
        })),

      assignScale: (itemId, scale) =>
        set(state => ({
          items: state.items.map(item =>
            item.id === itemId ? { ...item, scale, scaleAutoConnect: true } : item,
          ),
        })),

      forgetScale: itemId =>
        set(state => ({
          items: state.items.map(item =>
            item.id === itemId ? { ...item, scale: null, scaleAutoConnect: false } : item,
          ),
        })),

      setScaleAutoConnect: (itemId, autoConnect) =>
        set(state => ({
          items: state.items.map(item =>
            item.id === itemId ? { ...item, scaleAutoConnect: autoConnect } : item,
          ),
        })),

      assignScanner: (itemId, scanner) =>
        set(state => ({
          items: state.items.map(item =>
            item.id === itemId
              ? { ...item, scanner, scannerAutoConnect: true }
              : // One active scanner at a time: other items stop auto-connecting.
                { ...item, scannerAutoConnect: false },
          ),
        })),

      forgetScanner: itemId =>
        set(state => ({
          items: state.items.map(item =>
            item.id === itemId ? { ...item, scanner: null, scannerAutoConnect: false } : item,
          ),
        })),

      setDrawerAutoConnect: (itemId, autoConnect) =>
        set(state => ({
          items: state.items.map(item =>
            item.id === itemId ? { ...item, drawerAutoConnect: autoConnect } : item,
          ),
        })),

      setScannerAutoConnect: (itemId, autoConnect) =>
        set(state => ({
          items: state.items.map(item => {
            if (item.id === itemId) {
              return { ...item, scannerAutoConnect: autoConnect };
            }
            return autoConnect ? { ...item, scannerAutoConnect: false } : item;
          }),
        })),

      saveStation: (station, changes = {}) =>
        set(current => {
          const removeIds = new Set(changes.removeItemIds ?? []);
          stationMemberIds(station).forEach(id => removeIds.delete(id));
          const known = new Set(current.items.map(item => item.id));
          const state = {
            ...current,
            items: [
              ...current.items.filter(item => !removeIds.has(item.id)),
              ...(changes.newItems ?? []).filter(item => !known.has(item.id)),
            ],
            stations: [...removeIds].reduce(stationsWithoutItem, current.stations),
          };
          const members = new Set(stationMemberIds(station));
          let stations = state.stations.filter(other => other.id !== station.id);
          members.forEach(id => {
            stations = stationsWithoutItem(stations, id);
          });
          const existingIndex = state.stations.findIndex(other => other.id === station.id);
          const next =
            existingIndex >= 0 && existingIndex <= stations.length
              ? [...stations.slice(0, existingIndex), station, ...stations.slice(existingIndex)]
              : [...stations, station];
          return {
            stations: next,
            items: flattenEntries(buildEntries(state.items, next), state.items, next),
          };
        }),

      deleteStation: stationId =>
        set(state => {
          const station = state.stations.find(candidate => candidate.id === stationId);
          const members = new Set(station ? stationMemberIds(station) : []);
          return {
            stations: state.stations.filter(candidate => candidate.id !== stationId),
            items: state.items.filter(item => !members.has(item.id)),
          };
        }),

      setStationAutoConnect: (stationId, autoConnect) =>
        set(state => ({
          stations: state.stations.map(station =>
            station.id === stationId ? { ...station, autoConnect } : station,
          ),
        })),

      moveEntry: (from, to) =>
        set(state => {
          const entries = moveItem(buildEntries(state.items, state.stations), from, to);
          return { items: flattenEntries(entries, state.items, state.stations) };
        }),

      moveEntryUp: key => {
        const { items, stations } = get();
        const index = buildEntries(items, stations).findIndex(entry => entry.key === key);
        if (index > 0) {
          get().moveEntry(index, index - 1);
        }
      },

      moveEntryDown: key => {
        const { items, stations } = get();
        const entries = buildEntries(items, stations);
        const index = entries.findIndex(entry => entry.key === key);
        if (index >= 0 && index < entries.length - 1) {
          get().moveEntry(index, index + 1);
        }
      },

      setHasHydrated: hydrated => set({ hasHydrated: hydrated }),
    }),
    {
      name: appConfig.storage.tradeShowKey,
      // v2 (app 2.0) added `scale` to items; v3 (2.2) added `stations`; v4 (2.3) added the stations'
      // second drawer (`drawer2ItemId`) and items' `drawerAutoConnect` (mC-Connect Drawer). `merge`
      // fills all of them for old data.
      version: 4,
      migrate: persisted => persisted as Pick<TradeShowState, 'items' | 'stations'>,
      storage: persistStorage,
      partialize: state => ({ items: state.items, stations: state.stations }),
      // Drop items whose product no longer exists in the bundled catalog.
      merge: (persisted, current) => {
        const saved = persisted as Partial<Pick<TradeShowState, 'items' | 'stations'>> | undefined;
        const candidate = saved?.items;
        const persistedItems = Array.isArray(candidate) ? candidate : [];
        const validItems = persistedItems.filter(
          item => getProductById(item.productId) !== undefined,
        );
        const kindOf = new Map(validItems.map(item => [item.id, item.kind]));
        const persistedStations = Array.isArray(saved?.stations) ? saved.stations : [];
        // Keep stations whose printer is still a printer in the list; each product belongs to at
        // most one station (later duplicates are dropped).
        const used = new Set<string>();
        const claim = (id: string | null | undefined): string | null => {
          if (!id || !kindOf.has(id) || used.has(id)) {
            return null;
          }
          used.add(id);
          return id;
        };
        const stations: Station[] = [];
        persistedStations.forEach(station => {
          if (kindOf.get(station.printerItemId) !== 'printer' || used.has(station.printerItemId)) {
            return;
          }
          used.add(station.printerItemId);
          stations.push({
            ...station,
            drawerItemId: claim(station.drawerItemId),
            drawer2ItemId: claim(station.drawer2ItemId),
            scannerItemId: claim(station.scannerItemId),
            scannerMode: station.scannerMode === 'printer' ? 'printer' : 'direct',
            autoConnect: station.autoConnect ?? false,
          });
        });
        return {
          ...current,
          stations,
          items: persistedItems
            .filter(item => getProductById(item.productId) !== undefined)
            .map(item => ({
              ...item,
              scale: item.scale ?? null,
              scaleAutoConnect: item.scaleAutoConnect ?? (item.scale ?? null) !== null,
              scanner: item.scanner ?? null,
              scannerAutoConnect: item.scannerAutoConnect ?? false,
              drawerAutoConnect: item.drawerAutoConnect ?? false,
            })),
        };
      },
      // Mark hydrated even when loading failed (corrupt JSON / storage error) so the UI never hangs;
      // the list then simply starts empty.
      onRehydrateStorage: () => () => {
        useTradeShowStore.setState({ hasHydrated: true });
      },
    },
  ),
);

/** Selector helper: one station by id. */
export function selectStation(stationId: string) {
  return (state: TradeShowState): Station | undefined =>
    state.stations.find(station => station.id === stationId);
}

/** Selector helper: one item by id. */
export function selectItem(itemId: string) {
  return (state: TradeShowState): TradeShowItem | undefined =>
    state.items.find(item => item.id === itemId);
}
