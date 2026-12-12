import type { DrawerChannel, PrinterDescriptor } from './printer';
import type { ScannerDevice } from './scanner';

/**
 * POS Shop mode (v2.5): a demo retail point of sale on its own station (receipt printer, cash drawer,
 * barcode scanner). Money is always in integer cents.
 */

/** Shop sections: Star hardware, coffee & drinks, food & snacks, retail merchandise. */
export type PosCategory = 'star' | 'drinks' | 'snacks' | 'retail';

export interface PosProduct {
  /** Stable id, e.g. "star-mc-print3" or "cafe-latte". */
  id: string;
  name: string;
  category: PosCategory;
  priceCents: number;
  /** EAN-13 printed on the barcode sheet and read by the scanner. */
  barcode: string;
  /** Catalog image key (Star products), or `null` for a lettered placeholder tile. */
  image: string | null;
}

export interface CartLine {
  productId: string;
  quantity: number;
}

export interface SaleLine {
  productId: string;
  name: string;
  barcode: string;
  quantity: number;
  unitCents: number;
  totalCents: number;
}

export interface Totals {
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  itemCount: number;
}

export type Tender =
  | { type: 'cash'; tenderedCents: number; changeCents: number }
  | { type: 'card'; brand: string; last4: string; approvalCode: string };

export interface Sale extends Totals {
  /** Transaction number shown on the receipt and encoded in its barcode, e.g. "T001001". */
  id: string;
  /** ISO date-time. */
  createdAt: string;
  lines: SaleLine[];
  taxRatePercent: number;
  tender: Tender;
}

export interface PosSettings {
  storeName: string;
  /** Second header line on the receipt (e.g. address or slogan). */
  receiptHeader: string;
  /** e.g. 6.625 for 6.625 %. */
  taxRatePercent: number;
  currencySymbol: string;
}

/** Where the POS cash drawer is. */
export type PosDrawer =
  | { kind: 'none' }
  /** On the printer's DK port (channel 1 or 2), or the mPOP's built-in drawer (channel 1). */
  | { kind: 'printer'; channel: 1 | 2 }
  /** On an mC-Connect Drawer (its own connection), channels 1–4. */
  | { kind: 'controller'; device: PrinterDescriptor | null; channel: DrawerChannel };

export type PosScanner =
  | { mode: 'none' }
  /** USB scanner plugged into the POS printer (StarXpand input device). */
  | { mode: 'printer' }
  /** The scanner's own connection (StarSCAN). */
  | { mode: 'direct'; device: ScannerDevice | null };

export interface PosStation {
  printer: PrinterDescriptor | null;
  drawer: PosDrawer;
  scanner: PosScanner;
}

/** Device searches the POS Settings screen can open. */
export type PosDeviceSlot = 'printer' | 'drawerController';
