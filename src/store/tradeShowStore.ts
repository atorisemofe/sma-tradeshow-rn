import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { appConfig } from '../config/appConfig';
import { getProductById } from '../data/catalog';
import { persistStorage } from '../services/storage';
import type { CatalogEntry } from '../types/catalog';
import type { PrinterDescriptor } from '../types/printer';
import type { ScaleDescriptor } from '../types/scale';
import type { TradeShowItem } from '../types/tradeShow';
import { moveItem } from '../utils/reorder';

interface TradeShowState {
  /** Products added to the trade-show list, in display order. */
  items: TradeShowItem[];
  /** True once persisted state has been loaded from storage. */
  hasHydrated: boolean;

  /** Adds a product if not already in the list. */
  addProduct: (product: CatalogEntry) => void;
  /** Removes an item (and its printer connection). */
  removeItem: (itemId: string) => void;
  /** Adds the product if missing, otherwise removes it. Used by the Add Products screen. */
  toggleProduct: (product: CatalogEntry) => void;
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
  setHasHydrated: (hydrated: boolean) => void;
}

function toItem(product: CatalogEntry): TradeShowItem {
  return {
    id: product.id,
    productId: product.id,
    category: product.category,
    kind: product.kind,
    name: product.item,
    type: product.type,
    image: product.image,
    printer: null,
    scale: null,
    scaleAutoConnect: false,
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
      hasHydrated: false,

      addProduct: product => {
        if (get().items.some(item => item.id === product.id)) {
          return;
        }
        set(state => ({ items: [...state.items, toItem(product)] }));
      },

      removeItem: itemId =>
        set(state => ({ items: state.items.filter(item => item.id !== itemId) })),

      toggleProduct: product => {
        const exists = get().items.some(item => item.id === product.id);
        if (exists) {
          get().removeItem(product.id);
        } else {
          get().addProduct(product);
        }
      },

      clearAll: () => set({ items: [] }),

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
          items: state.items.map(item => (item.id === itemId ? { ...item, printer } : item)),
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

      setHasHydrated: hydrated => set({ hasHydrated: hydrated }),
    }),
    {
      name: appConfig.storage.tradeShowKey,
      // v2 (app 2.0) added `scale` to items; `merge` fills it for v1 data.
      version: 2,
      migrate: persisted => persisted as Pick<TradeShowState, 'items'>,
      storage: persistStorage,
      partialize: state => ({ items: state.items }),
      // Drop items whose product no longer exists in the bundled catalog.
      merge: (persisted, current) => {
        const candidate = (persisted as Partial<Pick<TradeShowState, 'items'>> | undefined)?.items;
        const persistedItems = Array.isArray(candidate) ? candidate : [];
        return {
          ...current,
          items: persistedItems
            .filter(item => getProductById(item.productId) !== undefined)
            .map(item => ({
              ...item,
              scale: item.scale ?? null,
              scaleAutoConnect: item.scaleAutoConnect ?? (item.scale ?? null) !== null,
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

/** Selector helper: one item by id. */
export function selectItem(itemId: string) {
  return (state: TradeShowState): TradeShowItem | undefined =>
    state.items.find(item => item.id === itemId);
}
