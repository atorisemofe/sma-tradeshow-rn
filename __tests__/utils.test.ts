import { getPartNumbers, getProductById, getProductsByCategory } from '../src/data/catalog';
import { strings } from '../src/i18n/strings';
import type { PrinterStatusSnapshot } from '../src/types/printer';
import type { TradeShowItem } from '../src/types/tradeShow';
import { formatReceiptTime } from '../src/utils/date';
import { normalizePaperWidthMm } from '../src/utils/paperWidth';
import { getPrinterErrorMessage } from '../src/utils/printerErrors';
import { isTwoInchModel, matchesCatalogItem } from '../src/utils/printerModels';
import { moveItem } from '../src/utils/reorder';
import { buildStatusRows } from '../src/utils/statusRows';
import { getTradeShowRowPresentation } from '../src/utils/tradeShowRow';

const BASE_STATUS: PrinterStatusSnapshot = {
  hasError: false,
  coverOpen: false,
  paperEmpty: false,
  paperNearEmpty: false,
  drawerOpenCloseSignal: false,
  paperPresent: undefined,
  drawer1OpenCloseSignal: undefined,
  drawer2OpenCloseSignal: undefined,
  drawer3OpenCloseSignal: undefined,
  drawer4OpenCloseSignal: undefined,
  drawer1OpenedMethod: undefined,
  drawer2OpenedMethod: undefined,
  externalDevice1Connected: undefined,
  externalDevice2Connected: undefined,
  externalDevice3Connected: undefined,
  externalDevice4Connected: undefined,
  detectedPaperWidth: undefined,
};

describe('printer model helpers', () => {
  it('matches SDK models to catalog items', () => {
    expect(matchesCatalogItem('mC_Print3', 'mC-Print3')).toBe(true);
    expect(matchesCatalogItem('TSP100IIILAN', 'TSP143III')).toBe(true);
    expect(matchesCatalogItem('TSP100IV_SK', 'TSP143IV SK')).toBe(true);
    expect(matchesCatalogItem('mPOP', 'mPOP®')).toBe(true);
    expect(matchesCatalogItem('mC_Print2', 'mC-Print3')).toBe(false);
    expect(matchesCatalogItem('Unknown', 'mC-Print3')).toBe(false);
    expect(matchesCatalogItem('CD5', 'Max Series Cash Drawers - CD5')).toBe(true);
    expect(matchesCatalogItem('CD5', 'mC-Print3')).toBe(false);
  });

  it('flags 2-inch models', () => {
    expect(isTwoInchModel('mC_Print2')).toBe(true);
    expect(isTwoInchModel('mC_Print3')).toBe(false);
  });
});

describe('paper width', () => {
  it('accepts millimetres and legacy codes', () => {
    expect(normalizePaperWidthMm(58)).toBe(58);
    expect(normalizePaperWidthMm(2)).toBe(39);
    expect(normalizePaperWidthMm(undefined)).toBeUndefined();
    expect(normalizePaperWidthMm(-1)).toBeUndefined();
  });
});

describe('catalog', () => {
  it('loads every category', () => {
    expect(getProductsByCategory('printers').length).toBeGreaterThan(20);
    expect(getProductsByCategory('scanners').length).toBe(8);
  });

  it('treats mPOP as a printer in the cash drawer category', () => {
    expect(getProductById('cashdrawers/mPOP®')?.kind).toBe('printer');
  });

  it('does not crash on mismatched part-number arrays (SM-T400)', () => {
    const product = getProductById('printers/SM-T400');
    expect(product).toBeDefined();
    const rows = product ? getPartNumbers(product) : [];
    expect(rows).toHaveLength(4);
    expect(rows[3]?.modelName).toBe('—');
  });
});

describe('status rows', () => {
  it('reports paper states with tones', () => {
    expect(
      buildStatusRows({ ...BASE_STATUS, paperEmpty: true }).find(r => r.key === 'paper'),
    ).toMatchObject({
      value: 'Paper End',
      tone: 'bad',
    });
    expect(
      buildStatusRows({ ...BASE_STATUS, paperNearEmpty: true }).find(r => r.key === 'paper')?.tone,
    ).toBe('warning');
  });

  it('reads drawer 1 open method from drawer 1 (Swift bug B2 fixed)', () => {
    const rows = buildStatusRows({
      ...BASE_STATUS,
      externalDevice1Connected: true,
      drawer1OpenedMethod: 'byCommand',
      drawer2OpenedMethod: 'byHand',
    });
    expect(rows.find(r => r.key === 'drawer1OpenMethod')?.value).toBe('Command');
  });

  it('omits fields the printer does not report', () => {
    const keys = buildStatusRows(BASE_STATUS).map(r => r.key);
    expect(keys).not.toContain('externalDevice1');
    expect(keys).not.toContain('paperPresent');
  });
});

describe('trade show row presentation', () => {
  const printerItem: TradeShowItem = {
    id: 'printers/mC-Print3',
    productId: 'printers/mC-Print3',
    category: 'printers',
    kind: 'printer',
    name: 'mC-Print3',
    type: 'Thermal',
    image: 'mc-print3-1-blk',
    printer: null,
    scale: null,
    scaleAutoConnect: false,
    scanner: null,
    scannerAutoConnect: false,
    drawerAutoConnect: false,
  };

  it('disconnected printer: connect enabled, print/status disabled', () => {
    const view = getTradeShowRowPresentation(printerItem, 'ios');
    expect(view.typeLabel).toBe('Thermal Printer');
    expect(view.connectEnabled).toBe(true);
    expect(view.printEnabled).toBe(false);
    expect(view.connectLabel).toBe('Connect');
  });

  it('connected LAN printer shows MAC and Disconnect', () => {
    const view = getTradeShowRowPresentation(
      {
        ...printerItem,
        printer: {
          interfaceType: 'lan',
          identifier: '00:11:62:00:00:01',
          model: 'mC_Print3',
          macAddress: '00:11:62:00:00:01',
          ipAddress: null,
        },
      },
      'ios',
    );
    expect(view.isConnected).toBe(true);
    expect(view.macLabel).toBe('MAC: 00:11:62:00:00:01');
    expect(view.connectLabel).toBe('Disconnect');
    expect(view.printEnabled).toBe(true);
  });

  it('stands show product info only', () => {
    const view = getTradeShowRowPresentation({ ...printerItem, kind: 'stand', type: 'Stand' }, 'ios');
    expect(view.showConnectButton).toBe(false);
    expect(view.showPrintButton).toBe(false);
  });

  it('kiosk printers keep a disabled Connect button (Swift parity)', () => {
    const view = getTradeShowRowPresentation(
      { ...printerItem, kind: 'kioskPrinter', type: 'Kiosk' },
      'ios',
    );
    expect(view.showConnectButton).toBe(true);
    expect(view.connectEnabled).toBe(false);
  });

  const cd5Item: TradeShowItem = {
    id: 'cashdrawers/Max Series Cash Drawers - CD5',
    productId: 'cashdrawers/Max Series Cash Drawers - CD5',
    category: 'cashdrawers',
    kind: 'cashDrawer',
    name: 'Max Series Cash Drawers - CD5',
    type: 'Cash Drawer',
    image: 'cashdrawer-cd5-1',
    printer: null,
    scale: null,
    scaleAutoConnect: false,
    scanner: null,
    scannerAutoConnect: false,
    drawerAutoConnect: false,
  };

  it('CD5 on Android: Connect enabled, Open Drawer disabled until connected, no print/status', () => {
    const view = getTradeShowRowPresentation(cd5Item, 'android');
    expect(view.showConnectButton).toBe(true);
    expect(view.connectEnabled).toBe(true);
    expect(view.showOpenDrawerButton).toBe(true);
    expect(view.openDrawerEnabled).toBe(false);
    expect(view.showPrintButton).toBe(false);
    expect(view.showStatusButton).toBe(false);
    expect(view.note).toBeNull();
  });

  it('connected CD5 on Android enables Open Drawer', () => {
    const view = getTradeShowRowPresentation(
      {
        ...cd5Item,
        printer: {
          interfaceType: 'usb',
          identifier: 'CD5-SERIAL-01',
          model: 'CD5',
          macAddress: null,
          ipAddress: null,
        },
      },
      'android',
    );
    expect(view.isConnected).toBe(true);
    expect(view.openDrawerEnabled).toBe(true);
    expect(view.connectLabel).toBe('Disconnect');
  });

  it('CD5 on iOS: no controls, shows the open-through-a-printer note', () => {
    const view = getTradeShowRowPresentation(cd5Item, 'ios');
    expect(view.showConnectButton).toBe(false);
    expect(view.showOpenDrawerButton).toBe(false);
    expect(view.note).toBe(strings.tradeShow.drawerViaPrinterNote);
  });

  it('other cash drawers stay info-only on both platforms', () => {
    const cd4 = { ...cd5Item, name: 'Choice Series Cash Drawers - CD4' };
    for (const platform of ['ios', 'android']) {
      const view = getTradeShowRowPresentation(cd4, platform);
      expect(view.showConnectButton).toBe(false);
      expect(view.showOpenDrawerButton).toBe(false);
      expect(view.note).toBeNull();
    }
  });
});

describe('misc utils', () => {
  it('moves items', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveItem(['a', 'b'], 5, 0)).toEqual(['a', 'b']);
  });

  it('formats receipt time', () => {
    expect(formatReceiptTime(new Date(2026, 0, 1, 15, 4))).toBe('03:04 PM');
    expect(formatReceiptTime(new Date(2026, 0, 1, 0, 30))).toBe('12:30 AM');
  });

  it('adds printer problems to error messages', () => {
    const message = getPrinterErrorMessage({
      code: 'unprintable',
      detail: 'x',
      status: { ...BASE_STATUS, coverOpen: true },
    });
    expect(message).toContain('cover is open');
  });
});
