import type { ReceiptLayout } from '../../../types/printer';

/**
 * Printable width of each layout, in dots (8 dots/mm).
 * - threeInch: 80 mm paper, 72 mm printable
 * - twoInch:   58 mm paper, 48 mm printable
 * - label39mm: ~36 mm printable (mC-Label3 media from 30 to 49 mm)
 * - label25mm: ~22 mm printable (mC-Label3 1-inch media, the narrowest it supports)
 */
export const PRINTABLE_DOTS: Readonly<Record<ReceiptLayout, number>> = {
  threeInch: 576,
  twoInch: 384,
  label39mm: 288,
  label25mm: 176,
};

/** Font A character cell width in dots. */
export const CHARACTER_WIDTH_DOTS = 12;

/** Characters per line for Font A at each layout. */
export const CHARACTERS_PER_LINE: Readonly<Record<ReceiptLayout, number>> = {
  threeInch: 48,
  twoInch: 32,
  label39mm: 24,
  label25mm: 14,
};

/** Logo width per layout, in dots (must fit the printable width). */
export const LOGO_WIDTH_DOTS: Readonly<Record<ReceiptLayout, number>> = {
  threeInch: 300,
  twoInch: 300,
  label39mm: 200,
  label25mm: 150,
};

/** Code128 narrow-bar width per layout, so the demo barcode fits the printable width. */
export const BARCODE_BAR_DOTS: Readonly<Record<ReceiptLayout, number>> = {
  threeInch: 2,
  twoInch: 2,
  label39mm: 1,
  label25mm: 1,
};

/** Layouts too narrow for the demo barcode / QR code (they are omitted there). */
export function supportsCodes(layout: ReceiptLayout): boolean {
  return layout !== 'label25mm';
}

/** Truncates `text` to `width` characters. */
export function fit(text: string, width: number): string {
  return text.length > width ? text.slice(0, Math.max(0, width)) : text;
}

/** Left text and right text on one line, padded to exactly `width` characters. */
export function twoColumns(left: string, right: string, width: number): string {
  const rightFitted = fit(right, width);
  const leftWidth = Math.max(0, width - rightFitted.length - 1);
  const leftFitted = fit(left, leftWidth);
  const gap = width - leftFitted.length - rightFitted.length;
  return `${leftFitted}${' '.repeat(Math.max(1, gap))}${rightFitted}`.slice(0, width);
}

/**
 * A label/amount pair. Uses one line when both fit with a readable gap, otherwise puts the label
 * on its own line and right-aligns the amount below (narrow label media).
 */
export function labelAmountLines(label: string, amount: string, width: number): string[] {
  if (label.length + amount.length + 1 <= width) {
    return [twoColumns(label, amount, width)];
  }
  return [...wrap(label, width), amount.padStart(width)];
}

/** Three columns (e.g. SKU | Description | Total) with fixed first/last widths. */
export function threeColumns(
  first: string,
  middle: string,
  last: string,
  width: number,
  firstWidth: number,
  lastWidth: number,
): string {
  const middleWidth = Math.max(0, width - firstWidth - lastWidth - 2);
  const a = fit(first, firstWidth).padEnd(firstWidth);
  const b = fit(middle, middleWidth).padEnd(middleWidth);
  const c = fit(last, lastWidth).padStart(lastWidth);
  return `${a} ${b} ${c}`;
}

/**
 * Word-wraps `text` to lines of at most `width` characters. Words longer than `width` are split.
 * Existing line breaks are kept.
 */
export function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let current = '';
    for (const word of paragraph.split(' ').filter(part => part.length > 0)) {
      let remaining = word;
      while (remaining.length > width) {
        if (current) {
          lines.push(current);
          current = '';
        }
        lines.push(remaining.slice(0, width));
        remaining = remaining.slice(width);
      }
      if (!current) {
        current = remaining;
      } else if (current.length + 1 + remaining.length <= width) {
        current = `${current} ${remaining}`;
      } else {
        lines.push(current);
        current = remaining;
      }
    }
    lines.push(current);
  }
  return lines;
}

/** Wraps and joins with `\n`, ending with a newline. */
export function wrapText(text: string, width: number): string {
  return `${wrap(text, width).join('\n')}\n`;
}

/** A horizontal rule made of `char`. */
export function rule(width: number, char = '-'): string {
  return char.repeat(width);
}

/** Formats a number as a price with two decimals (no currency symbol). */
export function formatAmount(value: number): string {
  return value.toFixed(2);
}
