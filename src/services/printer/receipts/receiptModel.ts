/**
 * SDK-independent description of a receipt.
 *
 * Receipt templates (sampleReceipts.ts) produce an array of `ReceiptBlock`s; `commandBuilder.ts`
 * turns them into StarXpand commands. Keeping the content pure makes it unit-testable and lets the
 * same template render at 3", 2" and 39 mm widths.
 */

export type ReceiptAlignment = 'left' | 'center' | 'right';

export interface TextBlock {
  type: 'text';
  /** May contain `\n`. Printed as-is: consecutive blocks continue on the same line unless the text ends with `\n`. */
  text: string;
  align?: ReceiptAlignment;
  bold?: boolean;
  invert?: boolean;
  underline?: boolean;
  /** Character magnification (1–6). */
  magnification?: { width: number; height: number };
}

export interface LogoBlock {
  type: 'logo';
  /** Printed width in dots (must fit the printable width of the layout). */
  widthDots: number;
}

export interface BarcodeBlock {
  type: 'barcode';
  content: string;
  /** Narrow bar width in dots (smaller = narrower barcode). */
  barDots: number;
}

export interface QrCodeBlock {
  type: 'qrCode';
  content: string;
}

export interface FeedBlock {
  type: 'feed';
  lines: number;
}

export type ReceiptBlock = TextBlock | LogoBlock | BarcodeBlock | QrCodeBlock | FeedBlock;

export interface ReceiptDocument {
  blocks: ReceiptBlock[];
  /** Open the cash drawer on channel 1 after printing (retail demo, as in the Swift app). */
  openDrawer: boolean;
  /** Restrict the printable width (mm), used by the 39 mm label layout. */
  printableAreaMm?: number;
  cut: 'partial' | 'full';
}
