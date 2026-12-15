/**
 * POS Shop (v2.5): money maths, barcodes (EAN-13 numbers, Code 128 encoding and raster), products,
 * the POS store (cart → sale), station rules and the receipt / barcode sheet layouts.
 */
import { getPosProductImage } from '../src/assets/images';
import {
  POS_CATEGORIES,
  POS_PRODUCTS,
  posProductsIn,
  searchPosProducts,
} from '../src/data/posProducts';
import { fitsPosSlot } from '../src/hooks/usePosDeviceFlow';
import { buildBarcodeSheet, buildPosReceipt } from '../src/services/printer/receipts/posReceipt';
import { rasterizeCode128 } from '../src/services/printer/receipts/raster/barcodeRasterizer';
import { CHARACTERS_PER_LINE } from '../src/services/printer/receipts/textLayout';
import { IDLE_STATION } from '../src/services/stations/StationConnectionManager';
import { DEFAULT_POS_SETTINGS, EMPTY_POS_STATION, usePosStore } from '../src/store/posStore';
import type { PrinterDescriptor, ReceiptLayout } from '../src/types/printer';
import type { Sale } from '../src/types/pos';
import { CODE128_PATTERNS, code128Modules, code128Values } from '../src/utils/code128';
import {
  addToCart,
  changeDue,
  computeTotals,
  demoBarcode,
  ean13CheckDigit,
  fakeCardApproval,
  findProductByBarcode,
  formatMoney,
  isValidEan13,
  parseMoney,
  productInitials,
  quickTenders,
  saleLines,
  setCartQuantity,
  transactionId,
} from '../src/utils/pos';
import {
  effectivePosDrawer,
  effectivePosScanner,
  posDeviceLines,
  posDrawerOpen,
} from '../src/utils/posStation';

jest.mock('react-native-device-info', () => ({
  __esModule: true,
  default: { isEmulatorSync: () => true, getVersion: () => '1', getBuildNumber: () => '1' },
}));
jest.mock('../src/services/printer/PrinterService', () => ({ printerService: {} }));

const printer = (model: PrinterDescriptor['model']): PrinterDescriptor => ({
  interfaceType: 'lan',
  identifier: '00:11:62:00:00:42',
  model,
  macAddress: '00:11:62:00:00:42',
  ipAddress: null,
});

describe('money', () => {
  it('totals in cents with tax rounded on the subtotal', () => {
    const lines = saleLines(
      [
        { productId: 'drink-latte', quantity: 2 },
        { productId: 'snack-muffin', quantity: 1 },
        { productId: 'gone', quantity: 3 },
      ],
      POS_PRODUCTS,
    );
    expect(lines.map(line => line.totalCents)).toEqual([1100, 350]);
    expect(computeTotals(lines, 6.625)).toEqual({
      subtotalCents: 1450,
      taxCents: 96, // 96.0625 → 96
      totalCents: 1546,
      itemCount: 3,
    });
  });

  it('adds repeated items to the same line and removes lines at 0', () => {
    let cart = addToCart([], 'drink-latte');
    cart = addToCart(cart, 'drink-latte');
    cart = addToCart(cart, 'snack-chips');
    expect(cart).toEqual([
      { productId: 'drink-latte', quantity: 2 },
      { productId: 'snack-chips', quantity: 1 },
    ]);
    expect(setCartQuantity(cart, 'drink-latte', 0)).toEqual([
      { productId: 'snack-chips', quantity: 1 },
    ]);
  });

  it('offers quick cash tenders and computes change', () => {
    expect(quickTenders(1546)).toEqual([1546, 1600, 2000, 5000, 10000]);
    expect(quickTenders(2000)).toEqual([2000, 5000, 10000]);
    expect(quickTenders(12345)).toEqual([12345, 12400, 12500, 13000, 14000, 15000]);
    expect(changeDue(1546, 2000)).toBe(454);
    expect(changeDue(1546, 1500)).toBeNull();
  });

  it('parses and formats amounts', () => {
    expect(parseMoney('20')).toBe(2000);
    expect(parseMoney('$1,234.5')).toBe(123450);
    expect(parseMoney('12.345')).toBeNull();
    expect(parseMoney('abc')).toBeNull();
    expect(formatMoney(1546, '$')).toBe('$15.46');
    expect(formatMoney(5, '€')).toBe('€0.05');
    expect(transactionId(1001)).toBe('T001001');
  });

  it('fakes a card approval', () => {
    const approval = fakeCardApproval(() => 0.5);
    expect(approval.last4).toMatch(/^\d{4}$/);
    expect(approval.approvalCode).toMatch(/^[A-Z0-9]{6}$/);
    expect(['Visa', 'Mastercard', 'Amex', 'Discover']).toContain(approval.brand);
  });
});

describe('products and barcodes', () => {
  it('gives every product a unique, valid in-store EAN-13', () => {
    expect(ean13CheckDigit('400638133393')).toBe('1'); // 4006381333931 (known EAN)
    const codes = POS_PRODUCTS.map(product => product.barcode);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes.every(isValidEan13)).toBe(true);
    expect(codes.every(code => code.startsWith('200'))).toBe(true);
    expect(demoBarcode(1)).toBe(POS_PRODUCTS[0]?.barcode);
  });

  it('has three sections and an illustration for every product', () => {
    expect(POS_CATEGORIES).toEqual(['drinks', 'snacks', 'retail']);
    POS_CATEGORIES.forEach(category => expect(posProductsIn(category).length).toBeGreaterThan(5));
    POS_PRODUCTS.forEach(product =>
      expect(product.image && getPosProductImage(product.image)).toBeTruthy(),
    );
    expect(searchPosProducts('latte').map(product => product.id)).toEqual([
      'drink-latte',
      'drink-chai',
    ]);
    expect(productInitials('Bottled Water')).toBe('BW');
    expect(productInitials('Pen')).toBe('PE');
  });

  it('finds products from scans (EAN-13, UPC-A form, AIM prefix, noise)', () => {
    const latte = POS_PRODUCTS.find(product => product.id === 'drink-latte');
    if (!latte) {
      throw new Error('missing latte');
    }
    expect(findProductByBarcode(POS_PRODUCTS, latte.barcode)).toBe(latte);
    expect(findProductByBarcode(POS_PRODUCTS, `]E0${latte.barcode}\r`)).toBe(latte);
    expect(findProductByBarcode(POS_PRODUCTS, '4006381333931')).toBeUndefined();
    expect(findProductByBarcode(POS_PRODUCTS, '')).toBeUndefined();
  });

  it('encodes Code 128 (set B text, set C digits with a set B tail)', () => {
    expect(CODE128_PATTERNS).toHaveLength(107);
    CODE128_PATTERNS.slice(0, 106).forEach(pattern =>
      expect(pattern.split('').reduce((sum, width) => sum + Number(width), 0)).toBe(11),
    );
    // "Wikipedia" in set B has check symbol 88.
    expect(code128Values('Wikipedia')).toEqual([104, 55, 73, 75, 73, 80, 69, 68, 73, 65, 88, 106]);
    const ean = code128Values('2000000000017');
    expect(ean[0]).toBe(105); // start C
    expect(ean.slice(1, 7)).toEqual([20, 0, 0, 0, 0, 1]);
    expect(ean[7]).toBe(100); // switch to B for the 13th digit
    const modules = code128Modules('T001001');
    expect(modules.length % 2).toBe(1); // starts and ends with a bar
    expect(() => code128Values('é')).toThrow();
  });

  it('rasterizes a barcode that fits the paper (graphic-only printers)', () => {
    const wide = rasterizeCode128('2000000000017', 2, 576);
    expect(wide.width).toBe(576);
    expect(wide.pixels.some(pixel => pixel === 1)).toBe(true);
    // Too wide at 2 dots for 1" labels: narrows to 1 dot instead of clipping.
    const narrow = rasterizeCode128('T001001', 2, 176);
    const firstRow = Array.from(narrow.pixels.slice(0, narrow.width));
    expect(firstRow[0]).toBe(0);
    expect(firstRow[firstRow.length - 1]).toBe(0);
  });
});

describe('POS store', () => {
  beforeEach(() => {
    usePosStore.setState({
      cart: [],
      lastSale: null,
      nextTransaction: 1001,
      settings: DEFAULT_POS_SETTINGS,
      station: EMPTY_POS_STATION,
    });
  });

  it('rings up a sale, numbers it and starts a new cart', () => {
    const store = usePosStore.getState();
    store.addProduct('drink-latte');
    store.addProduct('drink-latte');
    store.addProduct('retail-sunglasses');
    const sale = usePosStore
      .getState()
      .completeSale(
        { type: 'cash', tenderedCents: 40000, changeCents: 0 },
        new Date('2026-12-10T15:04:00'),
      );
    expect(sale).toMatchObject({
      id: 'T001001',
      subtotalCents: 3599,
      taxCents: 238, // 238.43 → 238
      totalCents: 3837,
    });
    expect(usePosStore.getState()).toMatchObject({
      cart: [],
      lastSale: sale,
      nextTransaction: 1002,
    });
    expect(
      usePosStore.getState().completeSale({ type: 'cash', tenderedCents: 0, changeCents: 0 }),
    ).toBeNull();
  });

  it('sets up the station devices', () => {
    const store = usePosStore.getState();
    store.setPrinter(printer('mC_Print3'));
    expect(usePosStore.getState().autoConnect).toBe(true);
    store.setDrawerChannel(2);
    expect(usePosStore.getState().station.drawer).toEqual({ kind: 'printer', channel: 2 });
    store.setDrawerController(printer('mC_Connect_Drawer'));
    store.setDrawerChannel(4);
    expect(usePosStore.getState().station.drawer).toMatchObject({ kind: 'controller', channel: 4 });
    store.setDirectScanner({ id: 'S1', name: 'BSH-20B', connectionType: 'BLE' });
    expect(usePosStore.getState().station.scanner).toMatchObject({ mode: 'direct' });
  });

  it('upgrades saved data and drops cart lines for removed products', () => {
    const merge = usePosStore.persist.getOptions().merge;
    const merged = merge?.(
      {
        cart: [
          { productId: 'gone', quantity: 1 },
          { productId: 'drink-latte', quantity: 2 },
        ],
      },
      usePosStore.getState(),
    );
    expect(merged?.cart).toEqual([{ productId: 'drink-latte', quantity: 2 }]);
    expect(merged?.settings).toEqual(DEFAULT_POS_SETTINGS);
  });
});

describe('POS station rules', () => {
  it('uses the drawer the printer can drive', () => {
    expect(effectivePosDrawer({ ...EMPTY_POS_STATION, printer: printer('mC_Print3') })).toEqual({
      kind: 'printer',
      channel: 1,
    });
    // SM-L200 has no DK port; mPOP's drawer is built in (channel 1).
    expect(effectivePosDrawer({ ...EMPTY_POS_STATION, printer: printer('SM_L200') })).toEqual({
      kind: 'none',
    });
    expect(
      effectivePosDrawer({
        ...EMPTY_POS_STATION,
        printer: printer('mPOP'),
        drawer: { kind: 'printer', channel: 2 },
      }),
    ).toEqual({ kind: 'printer', channel: 1 });
    expect(
      effectivePosDrawer({
        ...EMPTY_POS_STATION,
        drawer: { kind: 'controller', device: null, channel: 3 },
      }),
    ).toEqual({ kind: 'none' });
  });

  it('only uses a scanner via printer on printers that pass scans', () => {
    const viaPrinter = { mode: 'printer' } as const;
    expect(
      effectivePosScanner({
        ...EMPTY_POS_STATION,
        printer: printer('TSP100IIIW'),
        scanner: viaPrinter,
      }),
    ).toEqual({ mode: 'none' });
    expect(
      effectivePosScanner({
        ...EMPTY_POS_STATION,
        printer: printer('mC_Print3'),
        scanner: viaPrinter,
      }),
    ).toEqual(viaPrinter);
  });

  it('reads the drawer state from the right link and describes each device', () => {
    const printerLink = {
      ...IDLE_STATION,
      status: 'connected' as const,
      drawerOpen: true,
      drawer2Open: false,
    };
    const drawerLink = {
      ...IDLE_STATION,
      status: 'connected' as const,
      drawerPorts: [
        { connected: true, open: null },
        { connected: true, open: false },
        { connected: true, open: true },
        { connected: false, open: null },
      ],
    };
    expect(posDrawerOpen({ kind: 'printer', channel: 1 }, printerLink, IDLE_STATION)).toBe(true);
    expect(posDrawerOpen({ kind: 'printer', channel: 2 }, printerLink, IDLE_STATION)).toBe(false);
    expect(
      posDrawerOpen(
        { kind: 'controller', device: printer('mC_Connect_Drawer'), channel: 3 },
        IDLE_STATION,
        drawerLink,
      ),
    ).toBe(true);

    const station = {
      ...EMPTY_POS_STATION,
      printer: printer('mC_Print3'),
      scanner: { mode: 'printer' } as const,
    };
    const lines = posDeviceLines(station, printerLink, IDLE_STATION, 'DISCONNECTED');
    expect(lines.printer).toMatchObject({
      label: 'mC-Print3 · LAN',
      detail: 'Connected',
      tone: 'connected',
    });
    expect(lines.drawer).toMatchObject({
      label: 'Cash drawer · Channel 1',
      detail: 'Open',
      tone: 'pending',
    });
    expect(lines.scanner).toMatchObject({ label: 'Scanner via printer', tone: 'connected' });
    expect(
      posDeviceLines(EMPTY_POS_STATION, IDLE_STATION, IDLE_STATION, 'DISCONNECTED').printer,
    ).toMatchObject({
      label: 'No receipt printer',
      tone: 'neutral',
    });
  });

  it('accepts only printers for the printer slot and the mC-Connect Drawer for the drawer slot', () => {
    expect(fitsPosSlot('printer', printer('TSP100IIIW'))).toBe(true);
    expect(fitsPosSlot('printer', printer('CD5'))).toBe(false);
    expect(fitsPosSlot('printer', printer('mC_Connect_Drawer'))).toBe(false);
    expect(fitsPosSlot('drawerController', printer('mC_Connect_Drawer'))).toBe(true);
    expect(fitsPosSlot('drawerController', printer('mC_Print3'))).toBe(false);
  });
});

describe('POS receipts', () => {
  const sale = (tender: Sale['tender']): Sale => {
    const lines = saleLines(
      [
        { productId: 'drink-latte', quantity: 3 },
        { productId: 'retail-tote', quantity: 1 },
      ],
      POS_PRODUCTS,
    );
    return {
      id: 'T001042',
      createdAt: '2026-12-10T15:04:00.000Z',
      lines,
      taxRatePercent: 6.625,
      tender,
      ...computeTotals(lines, 6.625),
    };
  };
  const layouts: ReceiptLayout[] = ['threeInch', 'twoInch', 'label39mm', 'label25mm'];

  const textOf = (doc: ReturnType<typeof buildPosReceipt>): string =>
    doc.blocks.map(block => (block.type === 'text' ? block.text : '')).join('');

  it.each(layouts)('fits every line in the %s width', layout => {
    for (const doc of [
      buildPosReceipt(
        sale({ type: 'cash', tenderedCents: 20000, changeCents: 500 }),
        DEFAULT_POS_SETTINGS,
        layout,
      ),
      buildPosReceipt(
        sale({ type: 'card', brand: 'Mastercard', last4: '4242', approvalCode: 'A1B2C3' }),
        DEFAULT_POS_SETTINGS,
        layout,
        { reprint: true },
      ),
      buildBarcodeSheet(POS_PRODUCTS, DEFAULT_POS_SETTINGS, layout),
    ]) {
      for (const block of doc.blocks) {
        if (block.type !== 'text') {
          continue;
        }
        const scale = block.magnification?.width ?? 1;
        block.text
          .split('\n')
          .forEach(line =>
            expect(line.length * scale).toBeLessThanOrEqual(CHARACTERS_PER_LINE[layout]),
          );
      }
    }
  });

  it('prints items, totals and the tender', () => {
    const cash = buildPosReceipt(
      sale({ type: 'cash', tenderedCents: 20000, changeCents: 500 }),
      DEFAULT_POS_SETTINGS,
      'threeInch',
    );
    const text = textOf(cash);
    expect(text).toContain('3 x Latte');
    expect(text).toContain('@ 5.50');
    expect(text).toContain('Tax (6.625%)');
    expect(text).toContain('Change');
    expect(cash.openDrawer).toBe(false); // The drawer is opened separately (POS drawer channel).
    expect(cash.blocks).toContainEqual({ type: 'barcode', content: 'T001042', barDots: 2 });

    const card = textOf(
      buildPosReceipt(
        sale({ type: 'card', brand: 'Visa', last4: '4242', approvalCode: 'A1B2C3' }),
        DEFAULT_POS_SETTINGS,
        'threeInch',
        { reprint: true },
      ),
    );
    expect(card).toContain('*** REPRINT ***');
    expect(card).toContain('XXXX4242');
    expect(card).toContain('A1B2C3');
  });

  it('lists every product on the barcode sheet', () => {
    const sheet = buildBarcodeSheet(POS_PRODUCTS, DEFAULT_POS_SETTINGS, 'threeInch');
    const barcodes = sheet.blocks.filter(block => block.type === 'barcode');
    expect(barcodes).toHaveLength(POS_PRODUCTS.length);
  });
});
