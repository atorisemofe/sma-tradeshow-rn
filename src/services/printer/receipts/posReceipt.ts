import type { ReceiptLayout } from '../../../types/printer';
import type { PosProduct, PosSettings, Sale } from '../../../types/pos';
import { formatReceiptDate, formatReceiptTime } from '../../../utils/date';
import { formatCents } from '../../../utils/pos';
import type { ReceiptBlock, ReceiptDocument } from './receiptModel';
import {
  BARCODE_BAR_DOTS,
  CHARACTERS_PER_LINE,
  LOGO_WIDTH_DOTS,
  labelAmountLines,
  rule,
  supportsCodes,
  wrapText,
} from './textLayout';

/**
 * POS Shop receipts (v2.5): the customer receipt for a completed sale and the product barcode sheet.
 * Built from the real sale, at every layout (3", 2", label media), with the same blocks as the
 * sample receipts so graphic-only printers get the rasterized version automatically.
 */

function header(settings: PosSettings, layout: ReceiptLayout): ReceiptBlock[] {
  const width = CHARACTERS_PER_LINE[layout];
  const blocks: ReceiptBlock[] = [
    { type: 'logo', widthDots: LOGO_WIDTH_DOTS[layout] },
    { type: 'text', text: wrapText(settings.storeName, width), align: 'center', bold: true },
  ];
  if (settings.receiptHeader.trim()) {
    blocks.push({ type: 'text', text: wrapText(settings.receiptHeader, width), align: 'center' });
  }
  blocks.push({ type: 'feed', lines: 1 });
  return blocks;
}

function money(cents: number, settings: PosSettings): string {
  return `${settings.currencySymbol}${formatCents(cents)}`;
}

/** "Date: 12/10/2026  Time: 3:04 PM" on one line when it fits, else two lines. */
function dateLines(date: Date, width: number): string {
  const left = `Date: ${formatReceiptDate(date)}`;
  const right = `Time: ${formatReceiptTime(date)}`;
  return left.length + right.length + 1 <= width
    ? `${labelAmountLines(left, right, width).join('\n')}\n`
    : `${formatReceiptDate(date)}\n${formatReceiptTime(date)}\n`;
}

/** Trims a percentage for display: 6.625 → "6.625", 8 → "8". */
function percent(rate: number): string {
  return `${Number(rate.toFixed(3))}%`;
}

/**
 * Customer receipt for `sale`.
 * @param options.reprint Marks the copy as a reprint.
 */
export function buildPosReceipt(
  sale: Sale,
  settings: PosSettings,
  layout: ReceiptLayout,
  options: { reprint?: boolean } = {},
): ReceiptDocument {
  const width = CHARACTERS_PER_LINE[layout];
  const date = new Date(sale.createdAt);
  const itemLines = sale.lines.flatMap(line => {
    const name = line.quantity > 1 ? `${line.quantity} x ${line.name}` : line.name;
    const lines = labelAmountLines(name, formatCents(line.totalCents), width);
    return line.quantity > 1
      ? [...lines, `  @ ${formatCents(line.unitCents)}`.slice(0, width)]
      : lines;
  });
  const totalText = money(sale.totalCents, settings);
  const magnifiedWidth = Math.floor(width / 2);
  const totalBlock: ReceiptBlock =
    'TOTAL'.length + 1 + totalText.length <= magnifiedWidth
      ? {
          type: 'text',
          text: `${labelAmountLines('TOTAL', totalText, magnifiedWidth).join('\n')}\n`,
          magnification: { width: 2, height: 2 },
        }
      : {
          type: 'text',
          text: `${labelAmountLines('TOTAL', totalText, width).join('\n')}\n`,
          bold: true,
        };

  const tender = sale.tender;
  const tenderLines =
    tender.type === 'cash'
      ? [
          ...labelAmountLines('Cash', formatCents(tender.tenderedCents), width),
          ...labelAmountLines('Change', formatCents(tender.changeCents), width),
        ]
      : [
          ...labelAmountLines(tender.brand, formatCents(sale.totalCents), width),
          ...labelAmountLines('Card', `XXXX${tender.last4}`, width),
          ...labelAmountLines('Approval', tender.approvalCode, width),
        ];

  const blocks: ReceiptBlock[] = [
    ...header(settings, layout),
    ...(options.reprint
      ? ([
          { type: 'text', text: wrapText('*** REPRINT ***', width), align: 'center', bold: true },
        ] satisfies ReceiptBlock[])
      : []),
    { type: 'text', text: `${dateLines(date, width)}` },
    { type: 'text', text: `${labelAmountLines('Transaction', sale.id, width).join('\n')}\n` },
    { type: 'text', text: `${rule(width)}\n` },
    { type: 'text', text: `${itemLines.join('\n')}\n` },
    { type: 'text', text: `${rule(width)}\n` },
    {
      type: 'text',
      text: `${[
        ...labelAmountLines(
          `Subtotal (${sale.itemCount} item${sale.itemCount === 1 ? '' : 's'})`,
          formatCents(sale.subtotalCents),
          width,
        ),
        ...labelAmountLines(
          `Tax (${percent(sale.taxRatePercent)})`,
          formatCents(sale.taxCents),
          width,
        ),
      ].join('\n')}\n`,
    },
    totalBlock,
    { type: 'text', text: `${rule(width)}\n${tenderLines.join('\n')}\n` },
    { type: 'feed', lines: 1 },
    ...(supportsCodes(layout)
      ? ([
          { type: 'barcode', content: sale.id, barDots: BARCODE_BAR_DOTS[layout] },
          { type: 'feed', lines: 1 },
        ] satisfies ReceiptBlock[])
      : []),
    { type: 'text', text: wrapText('Thank you for shopping with us!', width), align: 'center' },
    {
      type: 'text',
      text: wrapText('Demo transaction - no payment was taken', width),
      align: 'center',
    },
  ];
  return { blocks, openDrawer: false, cut: 'partial' };
}

/** Product barcode sheet: name, price and a Code 128 of each product's barcode, to scan at demos. */
export function buildBarcodeSheet(
  products: readonly PosProduct[],
  settings: PosSettings,
  layout: ReceiptLayout,
): ReceiptDocument {
  const width = CHARACTERS_PER_LINE[layout];
  const blocks: ReceiptBlock[] = [
    ...header(settings, layout),
    { type: 'text', text: wrapText('PRODUCT BARCODES', width), align: 'center', bold: true },
    { type: 'feed', lines: 1 },
  ];
  for (const product of products) {
    blocks.push({
      type: 'text',
      text: `${labelAmountLines(product.name, money(product.priceCents, settings), width).join(
        '\n',
      )}\n`,
      bold: true,
    });
    blocks.push(
      supportsCodes(layout)
        ? { type: 'barcode', content: product.barcode, barDots: BARCODE_BAR_DOTS[layout] }
        : { type: 'text', text: `${product.barcode}\n` },
    );
    blocks.push({ type: 'feed', lines: 1 });
  }
  return { blocks, openDrawer: false, cut: 'partial' };
}
