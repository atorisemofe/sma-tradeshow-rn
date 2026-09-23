import type { CategoryKey, DeviceKind } from './catalog';
import type { PrinterDescriptor } from './printer';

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
}
