import { selectReceiptLayout } from '../src/services/printer/receipts/layoutSelector';
import {
  buildConnectionTestReceipt,
  buildSampleReceipt,
} from '../src/services/printer/receipts/sampleReceipts';
import type { ReceiptDocument } from '../src/services/printer/receipts/receiptModel';
import {
  CHARACTERS_PER_LINE,
  threeColumns,
  twoColumns,
} from '../src/services/printer/receipts/textLayout';
import type { ReceiptLayout, ReceiptType } from '../src/types/printer';

const NOW = new Date(2026, 8, 23, 15, 4);

function textLines(document: ReceiptDocument): { line: string; magnified: boolean }[] {
  return document.blocks.flatMap(block =>
    block.type === 'text'
      ? block.text
          .split('\n')
          .filter(line => line.length > 0)
          .map(line => ({ line, magnified: (block.magnification?.width ?? 1) > 1 }))
      : [],
  );
}

describe('selectReceiptLayout', () => {
  it('uses the 2-inch layout for 2-inch printers', () => {
    expect(selectReceiptLayout('mC_Print2', 'retail', undefined)).toBe('twoInch');
    expect(selectReceiptLayout('mPOP', 'hospitality', undefined)).toBe('twoInch');
  });

  it('uses the 3-inch layout for other printers, including TSP100III (rendered as an image)', () => {
    expect(selectReceiptLayout('mC_Print3', 'retail', undefined)).toBe('threeInch');
    expect(selectReceiptLayout('TSP100IIILAN', 'retail', undefined)).toBe('threeInch');
  });

  it('always uses the 39 mm layout for the 39 mm receipt', () => {
    expect(selectReceiptLayout('mC_Print3', 'label39mm', undefined)).toBe('label39mm');
  });

  it('picks the mC-Label3 layout from the detected paper width across 1"-3" media', () => {
    expect(selectReceiptLayout('mC_Label3', 'retail', 80)).toBe('threeInch');
    expect(selectReceiptLayout('mC_Label3', 'retail', 76)).toBe('threeInch');
    expect(selectReceiptLayout('mC_Label3', 'retail', 58)).toBe('twoInch');
    expect(selectReceiptLayout('mC_Label3', 'retail', 51)).toBe('twoInch');
    expect(selectReceiptLayout('mC_Label3', 'retail', 39)).toBe('label39mm');
    expect(selectReceiptLayout('mC_Label3', 'retail', 30)).toBe('label39mm');
    expect(selectReceiptLayout('mC_Label3', 'retail', 25)).toBe('label25mm');
    expect(selectReceiptLayout('mC_Label3', 'retail', 1)).toBe('twoInch'); // legacy code 1 = 58 mm
    expect(selectReceiptLayout('mC_Label3', 'retail', undefined)).toBe('threeInch');
  });

  it('uses the 1-inch label version of the 39 mm receipt on narrow mC-Label3 media', () => {
    expect(selectReceiptLayout('mC_Label3', 'label39mm', 25)).toBe('label25mm');
    expect(selectReceiptLayout('mC_Label3', 'label39mm', 80)).toBe('label39mm');
  });
});

describe('text layout', () => {
  it('pads two columns to the exact width', () => {
    expect(twoColumns('Subtotal', '12.00', 20)).toBe('Subtotal       12.00');
    expect(twoColumns('A very long description here', '1.00', 16)).toHaveLength(16);
  });

  it('pads three columns to the exact width', () => {
    expect(threeColumns('SKU', 'Description', 'Total', 48, 10, 8)).toHaveLength(48);
  });
});

describe('sample receipts', () => {
  const layouts: ReceiptLayout[] = ['threeInch', 'twoInch', 'label39mm', 'label25mm'];
  const receipts: ReceiptType[] = ['retail', 'hospitality'];

  it.each(layouts.flatMap(layout => receipts.map(receipt => [receipt, layout] as const)))(
    '%s receipt fits the %s line width',
    (receipt, layout) => {
      const document = buildSampleReceipt(receipt, layout, NOW, undefined);
      const width = CHARACTERS_PER_LINE[layout];
      for (const { line, magnified } of textLines(document)) {
        expect(line.length * (magnified ? 2 : 1)).toBeLessThanOrEqual(width);
      }
    },
  );

  it.each(['label39mm', 'label25mm'] as const)(
    'the label fits %s media and carries the printable area',
    layout => {
      const document = buildSampleReceipt('label39mm', layout, NOW, 36);
      expect(document.printableAreaMm).toBe(36);
      for (const { line, magnified } of textLines(document)) {
        expect(line.length * (magnified ? 2 : 1)).toBeLessThanOrEqual(CHARACTERS_PER_LINE[layout]);
      }
    },
  );

  it.each(layouts)('connection receipt fits %s', layout => {
    const document = buildConnectionTestReceipt(
      {
        interfaceType: 'bluetooth',
        identifier: 'mC-Label3-00112233',
        model: 'mC_Label3',
        macAddress: null,
        ipAddress: null,
      },
      layout,
    );
    for (const { line, magnified } of textLines(document)) {
      expect(line.length * (magnified ? 2 : 1)).toBeLessThanOrEqual(CHARACTERS_PER_LINE[layout]);
    }
  });

  it('omits barcode and QR code on 1-inch media', () => {
    const blocks = [
      ...buildSampleReceipt('retail', 'label25mm', NOW, undefined).blocks,
      ...buildSampleReceipt('hospitality', 'label25mm', NOW, undefined).blocks,
    ];
    expect(blocks.some(block => block.type === 'barcode' || block.type === 'qrCode')).toBe(false);
  });

  it('retail opens the drawer; others do not', () => {
    expect(buildSampleReceipt('retail', 'threeInch', NOW, undefined).openDrawer).toBe(true);
    expect(buildSampleReceipt('hospitality', 'threeInch', NOW, undefined).openDrawer).toBe(false);
  });

  it('every sample is marked as a sample and contains no legacy Nintendo names', () => {
    for (const receipt of ['retail', 'hospitality', 'label39mm'] as const) {
      const text = textLines(buildSampleReceipt(receipt, 'threeInch', NOW, undefined))
        .map(entry => entry.line)
        .join('\n');
      expect(text).toContain('SAMPLE');
      expect(text).not.toMatch(/mario|luigi|peach|bowser|mushroom/i);
    }
  });

  it('connection receipt includes model, interface and MAC', () => {
    const document = buildConnectionTestReceipt(
      {
        interfaceType: 'lan',
        identifier: '00:11:62:AA:BB:CC',
        model: 'mC_Print3',
        macAddress: '00:11:62:AA:BB:CC',
        ipAddress: '192.168.1.20',
      },
      'threeInch',
    );
    const text = textLines(document)
      .map(entry => entry.line)
      .join('\n');
    expect(text).toContain('Success!');
    expect(text).toContain('mC-Print3');
    expect(text).toContain('LAN');
    expect(text).toContain('MAC: 00:11:62:AA:BB:CC');
  });
});
