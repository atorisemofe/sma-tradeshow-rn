import type { PrinterDescriptor, ReceiptLayout, ReceiptType } from '../../../types/printer';
import { formatReceiptDate, formatReceiptTime } from '../../../utils/date';
import { getInterfaceLabel, getModelDisplayName } from '../../../utils/printerModels';
import type { ReceiptBlock, ReceiptDocument } from './receiptModel';
import {
  BARCODE_BAR_DOTS,
  CHARACTERS_PER_LINE,
  LOGO_WIDTH_DOTS,
  fit,
  formatAmount,
  labelAmountLines,
  rule,
  supportsCodes,
  threeColumns,
  wrapText,
} from './textLayout';

/**
 * Star-branded sample receipts used for trade-show demos.
 * They replace the Swift app's Nintendo-themed samples. Every receipt is clearly marked as a sample.
 * Each template renders at every layout (3", 2", 39 mm and 1" label media); lines are wrapped or
 * stacked so nothing exceeds the line width (enforced by __tests__/receipts.test.ts).
 */

const STORE = {
  name: 'STAR MICRONICS',
  subtitle: 'Demo Store',
  cafe: 'Star Cafe - Booth Edition',
  website: 'www.starmicronics.com',
  tagline: 'Always Leading, Always Innovating',
} as const;

const TAX_RATE = 0.06625;

interface LineItem {
  sku: string;
  description: string;
  price: number;
}

const RETAIL_ITEMS: readonly LineItem[] = [
  { sku: 'DEMO-1001', description: 'mC-Print3 Printer', price: 349.0 },
  { sku: 'DEMO-1002', description: 'mPOP POS Station', price: 399.0 },
  { sku: 'DEMO-1003', description: 'CD5 Cash Drawer', price: 129.0 },
  { sku: 'DEMO-1004', description: 'BSH-32B Scanner', price: 199.0 },
  { sku: 'DEMO-1005', description: 'mUnite Stand', price: 89.0 },
];

const CAFE_ITEMS: readonly LineItem[] = [
  { sku: '', description: 'Always Leading Latte', price: 5.5 },
  { sku: '', description: 'mC-Print Mocha', price: 5.75 },
  { sku: '', description: 'CloudPRNT Cold Brew', price: 4.75 },
  { sku: '', description: 'SteadyLAN Chai Latte', price: 5.25 },
  { sku: '', description: 'Blueberry Muffin', price: 3.5 },
];

function sum(items: readonly LineItem[]): number {
  return items.reduce((total, item) => total + item.price, 0);
}

function roundCents(value: number): number {
  return Math.round(value * 100) / 100;
}

function sampleBanner(width: number): string {
  return width >= 22 ? '*** SAMPLE RECEIPT ***' : '** SAMPLE **';
}

function headerBlocks(subtitle: string, layout: ReceiptLayout): ReceiptBlock[] {
  const width = CHARACTERS_PER_LINE[layout];
  return [
    { type: 'logo', widthDots: LOGO_WIDTH_DOTS[layout] },
    { type: 'text', text: wrapText(STORE.name, width), align: 'center', bold: true },
    {
      type: 'text',
      text: `${wrapText(subtitle, width)}${wrapText(STORE.website, width)}`,
      align: 'center',
    },
    { type: 'text', text: `${sampleBanner(width)}\n`, align: 'center', bold: true },
    { type: 'feed', lines: 1 },
  ];
}

function dateLines(now: Date, width: number): string {
  const date = `Date: ${formatReceiptDate(now)}`;
  const time = `Time: ${formatReceiptTime(now)}`;
  return date.length + time.length + 1 <= width
    ? `${labelAmountLines(date, time, width).join('\n')}\n`
    : `${formatReceiptDate(now)}\n${formatReceiptTime(now)}\n`;
}

function itemLines(items: readonly LineItem[], layout: ReceiptLayout, withSku: boolean): string {
  const width = CHARACTERS_PER_LINE[layout];
  const lines =
    withSku && layout === 'threeInch'
      ? [
          threeColumns('SKU', 'Description', 'Total', width, 10, 8),
          ...items.map(item =>
            threeColumns(item.sku, item.description, formatAmount(item.price), width, 10, 8),
          ),
        ]
      : items.flatMap(item => labelAmountLines(item.description, formatAmount(item.price), width));
  return `${lines.join('\n')}\n`;
}

/** Subtotal, tax, rule and the (magnified when it fits) total line. */
function totalBlocks(subtotal: number, width: number): { blocks: ReceiptBlock[]; total: number } {
  const tax = roundCents(subtotal * TAX_RATE);
  const total = roundCents(subtotal + tax);
  const totalAmount = `$${formatAmount(total)}`;
  const lines = [
    ...labelAmountLines('Subtotal', formatAmount(subtotal), width),
    ...labelAmountLines('Tax (6.625%)', formatAmount(tax), width),
    rule(width),
  ];
  const magnifiedWidth = Math.floor(width / 2);
  const totalBlock: ReceiptBlock =
    'Total'.length + 1 + totalAmount.length <= magnifiedWidth
      ? {
          type: 'text',
          text: `${labelAmountLines('Total', totalAmount, magnifiedWidth).join('\n')}\n`,
          magnification: { width: 2, height: 2 },
        }
      : {
          type: 'text',
          text: `${labelAmountLines('Total', totalAmount, width).join('\n')}\n`,
          bold: true,
        };
  return { blocks: [{ type: 'text', text: `${lines.join('\n')}\n` }, totalBlock], total };
}

/** Retail sample: store products, totals, return policy and a Code128 barcode. Opens drawer 1. */
export function buildRetailReceipt(layout: ReceiptLayout, now: Date): ReceiptDocument {
  const width = CHARACTERS_PER_LINE[layout];
  const totals = totalBlocks(sum(RETAIL_ITEMS), width);
  const blocks: ReceiptBlock[] = [
    ...headerBlocks(STORE.subtitle, layout),
    { type: 'text', text: `${dateLines(now, width)}${rule(width)}\n` },
    { type: 'text', text: 'SALE\n', bold: true },
    { type: 'text', text: `${itemLines(RETAIL_ITEMS, layout, true)}\n` },
    ...totals.blocks,
    {
      type: 'text',
      text: `${rule(width)}\nCharge\n${formatAmount(totals.total)}\n${wrapText(
        'Visa XXXX-XXXX-XXXX-0123',
        width,
      )}\n`,
    },
    { type: 'text', text: wrapText('Returns and Exchanges', width), invert: true },
    { type: 'text', text: 'Within ' },
    { type: 'text', text: '30 days', underline: true },
    { type: 'text', text: `\n${wrapText('with receipt and tags attached', width)}\n` },
    ...(supportsCodes(layout)
      ? ([
          { type: 'barcode', content: 'STAR-DEMO-01', barDots: BARCODE_BAR_DOTS[layout] },
          { type: 'feed', lines: 1 },
        ] satisfies ReceiptBlock[])
      : []),
    {
      type: 'text',
      text: wrapText(`Thank you for visiting ${STORE.name}!`, width),
      align: 'center',
    },
  ];
  return { blocks, openDrawer: true, cut: 'partial' };
}

/** Hospitality sample: café order at the Star Micronics booth with a QR code to the website. */
export function buildHospitalityReceipt(layout: ReceiptLayout, now: Date): ReceiptDocument {
  const width = CHARACTERS_PER_LINE[layout];
  const totals = totalBlocks(sum(CAFE_ITEMS), width);
  const blocks: ReceiptBlock[] = [
    ...headerBlocks(STORE.cafe, layout),
    { type: 'text', text: `${dateLines(now, width)}${rule(width)}\n` },
    { type: 'text', text: wrapText('ORDER #042 - DINE IN', width), bold: true },
    { type: 'text', text: `${itemLines(CAFE_ITEMS, layout, false)}\n` },
    ...totals.blocks,
    { type: 'text', text: `${rule(width)}\n${wrapText('Visa XXXX-XXXX-XXXX-0123', width)}\n` },
    {
      type: 'text',
      text: wrapText('THANKS FOR STOPPING BY THE STAR MICRONICS BOOTH!', width),
      align: 'center',
      bold: true,
    },
    ...(supportsCodes(layout)
      ? ([
          { type: 'text', text: wrapText('Scan to learn more:', width), align: 'center' },
          { type: 'qrCode', content: `https://${STORE.website}` },
        ] satisfies ReceiptBlock[])
      : []),
    { type: 'text', text: wrapText(STORE.tagline, width), align: 'center' },
  ];
  return { blocks, openDrawer: false, cut: 'partial' };
}

/** Drink order label (replaces the Swift "Matcha Latte" 39 mm label). 39 mm or 1-inch media. */
export function buildLabelReceipt(
  layout: 'label39mm' | 'label25mm',
  now: Date,
  printableAreaMm: number | undefined,
): ReceiptDocument {
  const width = CHARACTERS_PER_LINE[layout];
  const guestMagnified = 'GUEST'.length * 2 <= width;
  const blocks: ReceiptBlock[] = [
    { type: 'text', text: 'STAR CAFE\n', align: 'center', bold: true },
    {
      type: 'text',
      text: `${labelAmountLines('MOBILE 1/1', '#042', width).join('\n')}\n${rule(width)}\n`,
    },
    guestMagnified
      ? { type: 'text', text: 'GUEST\n', align: 'center', magnification: { width: 2, height: 2 } }
      : { type: 'text', text: 'GUEST\n', align: 'center', bold: true },
    {
      type: 'text',
      text: `${wrapText('Oat Milk Latte - 16 oz', width)}${wrapText(
        '+ Extra Espresso Shot',
        width,
      )}${wrapText('+ Vanilla', width)}\n`,
      bold: true,
    },
    { type: 'text', text: `${formatReceiptDate(now)}\n${formatReceiptTime(now)}\n` },
    { type: 'text', text: `${sampleBanner(width)}\n`, align: 'center' },
  ];
  return {
    blocks,
    openDrawer: false,
    cut: 'full',
    ...(printableAreaMm !== undefined ? { printableAreaMm } : {}),
  };
}

/** "Success!" receipt printed right after a printer is connected. */
export function buildConnectionTestReceipt(
  printer: PrinterDescriptor,
  layout: ReceiptLayout,
): ReceiptDocument {
  const width = CHARACTERS_PER_LINE[layout];
  const details = [
    getModelDisplayName(printer.model),
    `-- ${getInterfaceLabel(printer.interfaceType)} --`,
    `ID: ${printer.identifier}`,
    ...(printer.macAddress ? [`MAC: ${printer.macAddress}`] : []),
  ]
    .map(line => wrapText(line, width))
    .join('');
  const successMagnified = 'Success!'.length * 2 <= width;

  const blocks: ReceiptBlock[] = [
    { type: 'logo', widthDots: LOGO_WIDTH_DOTS[layout] },
    { type: 'feed', lines: 1 },
    successMagnified
      ? {
          type: 'text',
          text: 'Success!\n',
          align: 'center',
          bold: true,
          magnification: { width: 2, height: 2 },
        }
      : { type: 'text', text: `${fit('Success!', width)}\n`, align: 'center', bold: true },
    { type: 'feed', lines: 1 },
    { type: 'text', text: details, align: 'center' },
  ];
  return { blocks, openDrawer: false, cut: 'partial' };
}

/** Builds the requested sample receipt for a layout. */
export function buildSampleReceipt(
  receipt: ReceiptType,
  layout: ReceiptLayout,
  now: Date,
  label39mmPrintableAreaMm: number | undefined,
): ReceiptDocument {
  switch (receipt) {
    case 'retail':
      return buildRetailReceipt(layout, now);
    case 'hospitality':
      return buildHospitalityReceipt(layout, now);
    case 'label39mm':
      return buildLabelReceipt(
        layout === 'label25mm' ? 'label25mm' : 'label39mm',
        now,
        label39mmPrintableAreaMm,
      );
  }
}
