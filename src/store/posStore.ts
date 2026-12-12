import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { appConfig } from '../config/appConfig';
import { POS_PRODUCTS } from '../data/posProducts';
import { persistStorage } from '../services/storage';
import type { DrawerChannel, PrinterDescriptor } from '../types/printer';
import type {
  CartLine,
  PosDrawer,
  PosScanner,
  PosSettings,
  PosStation,
  Sale,
  Tender,
} from '../types/pos';
import type { ScannerDevice } from '../types/scanner';
import { addToCart, computeTotals, saleLines, setCartQuantity, transactionId } from '../utils/pos';

/**
 * POS Shop state (v2.5), persisted separately from the Trade Show list: the POS station, shop
 * settings, the open cart, the last completed sale (for Reprint) and the transaction counter.
 */

export const DEFAULT_POS_SETTINGS: PosSettings = {
  storeName: 'STAR MICRONICS',
  receiptHeader: 'Demo Store',
  taxRatePercent: 6.625,
  currencySymbol: '$',
};

export const EMPTY_POS_STATION: PosStation = {
  printer: null,
  drawer: { kind: 'printer', channel: 1 },
  scanner: { mode: 'none' },
};

/** First transaction number. */
const FIRST_TRANSACTION = 1001;

interface PosState {
  settings: PosSettings;
  station: PosStation;
  /** Keep the POS station connected / reconnect it when POS Shop opens. Cleared by Disconnect. */
  autoConnect: boolean;
  cart: CartLine[];
  lastSale: Sale | null;
  nextTransaction: number;
  hasHydrated: boolean;

  updateSettings: (changes: Partial<PosSettings>) => void;
  setPrinter: (printer: PrinterDescriptor | null) => void;
  setDrawer: (drawer: PosDrawer) => void;
  /** Pairs an mC-Connect Drawer as the POS drawer (keeps the chosen channel). */
  setDrawerController: (device: PrinterDescriptor) => void;
  setDrawerChannel: (channel: DrawerChannel) => void;
  setScanner: (scanner: PosScanner) => void;
  /** Stores the directly connected scanner (pairing) and selects Direct mode. */
  setDirectScanner: (device: ScannerDevice) => void;
  setAutoConnect: (autoConnect: boolean) => void;

  addProduct: (productId: string, quantity?: number) => void;
  setQuantity: (productId: string, quantity: number) => void;
  /** Void: empties the cart. */
  clearCart: () => void;
  /**
   * Completes the sale for the current cart with `tender`: numbers it, stores it as the last sale
   * and starts a new empty cart. Returns `null` when the cart is empty.
   */
  completeSale: (tender: Tender, now?: Date) => Sale | null;
  setHasHydrated: (hydrated: boolean) => void;
}

export const usePosStore = create<PosState>()(
  persist(
    (set, get) => ({
      settings: DEFAULT_POS_SETTINGS,
      station: EMPTY_POS_STATION,
      autoConnect: true,
      cart: [],
      lastSale: null,
      nextTransaction: FIRST_TRANSACTION,
      hasHydrated: false,

      updateSettings: changes => set(state => ({ settings: { ...state.settings, ...changes } })),

      setPrinter: printer =>
        set(state => ({ station: { ...state.station, printer }, autoConnect: printer !== null })),

      setDrawer: drawer => set(state => ({ station: { ...state.station, drawer } })),

      setDrawerController: device =>
        set(state => ({
          station: {
            ...state.station,
            drawer: {
              kind: 'controller',
              device,
              channel:
                state.station.drawer.kind === 'controller' ? state.station.drawer.channel : 1,
            },
          },
        })),

      setDrawerChannel: channel =>
        set(state => {
          const drawer = state.station.drawer;
          if (drawer.kind === 'controller') {
            return { station: { ...state.station, drawer: { ...drawer, channel } } };
          }
          if (drawer.kind === 'printer' && (channel === 1 || channel === 2)) {
            return { station: { ...state.station, drawer: { kind: 'printer', channel } } };
          }
          return {};
        }),

      setScanner: scanner => set(state => ({ station: { ...state.station, scanner } })),

      setDirectScanner: device =>
        set(state => ({ station: { ...state.station, scanner: { mode: 'direct', device } } })),

      setAutoConnect: autoConnect => set({ autoConnect }),

      addProduct: (productId, quantity = 1) =>
        set(state => ({ cart: addToCart(state.cart, productId, quantity) })),

      setQuantity: (productId, quantity) =>
        set(state => ({ cart: setCartQuantity(state.cart, productId, quantity) })),

      clearCart: () => set({ cart: [] }),

      completeSale: (tender, now = new Date()) => {
        const { cart, settings, nextTransaction } = get();
        const lines = saleLines(cart, POS_PRODUCTS);
        if (lines.length === 0) {
          return null;
        }
        const sale: Sale = {
          id: transactionId(nextTransaction),
          createdAt: now.toISOString(),
          lines,
          taxRatePercent: settings.taxRatePercent,
          tender,
          ...computeTotals(lines, settings.taxRatePercent),
        };
        set({ cart: [], lastSale: sale, nextTransaction: nextTransaction + 1 });
        return sale;
      },

      setHasHydrated: hydrated => set({ hasHydrated: hydrated }),
    }),
    {
      name: appConfig.storage.posKey,
      version: 1,
      storage: persistStorage,
      partialize: state => ({
        settings: state.settings,
        station: state.station,
        autoConnect: state.autoConnect,
        cart: state.cart,
        lastSale: state.lastSale,
        nextTransaction: state.nextTransaction,
      }),
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<PosState>;
        const known = new Set(POS_PRODUCTS.map(product => product.id));
        return {
          ...current,
          ...saved,
          settings: { ...DEFAULT_POS_SETTINGS, ...saved.settings },
          station: { ...EMPTY_POS_STATION, ...saved.station },
          // Drop cart lines whose product was removed from the shop.
          cart: (Array.isArray(saved.cart) ? saved.cart : []).filter(
            line => known.has(line.productId) && line.quantity > 0,
          ),
        };
      },
      onRehydrateStorage: () => () => {
        usePosStore.setState({ hasHydrated: true });
      },
    },
  ),
);
