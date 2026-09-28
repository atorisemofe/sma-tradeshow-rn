import type { CategoryKey, DeviceKind } from './catalog';
import type { PrinterDescriptor } from './printer';
import type { ScaleDescriptor } from './scale';
import type { ScannerDevice } from './scanner';

/** One product added to the trade-show list. Replaces the four parallel UserDefaults arrays of the Swift app. */
export interface TradeShowItem {
  /** Unique per list entry (a product can only be added once, so this equals `productId`). */
  id: string;
  /** Catalog id (`<category>/<item>`). */
  productId: string;
  category: CategoryKey;
  kind: DeviceKind;
  name: string;
  type: string;
  image: string;
  /** Printer this item is connected to; `null` when disconnected or not a printer. */
  printer: PrinterDescriptor | null;
  /** Scale paired with this item (v2); `null` when not paired or not a scale. */
  scale: ScaleDescriptor | null;
  /**
   * Keep the paired scale connected (and reconnect it when Trade Show opens). Cleared by the row's
   * Disconnect button; the pairing itself is kept.
   */
  scaleAutoConnect: boolean;
  /** Barcode scanner paired with this item (v2); `null` when not paired or not a scanner. */
  scanner: ScannerDevice | null;
  /** Keep the paired scanner connected / reconnect it on app start. Cleared by Disconnect. */
  scannerAutoConnect: boolean;
  /**
   * mC-Connect Drawer rows (v2.3): keep the paired controller connected (reconnect when Trade Show
   * opens). Set when it is paired or connected, cleared by Disconnect; the pairing is kept.
   */
  drawerAutoConnect: boolean;
}
