/**
 * mC-Connect Drawer (v2.3): catalog entry, model matching, per-port drawer signals, the held link
 * (events + status poll) and the Trade Show row with one line per plugged-in drawer.
 */
import { getProductImage } from '../src/assets/images';
import { getFeatures, getProductById } from '../src/data/catalog';
import {
  IDLE_STATION,
  StationConnectionManager,
} from '../src/services/stations/StationConnectionManager';
import { useTradeShowStore } from '../src/store/tradeShowStore';
import type {
  PrinterDescriptor,
  PrinterResult,
  PrinterSessionEvents,
  PrinterSessionInfo,
  PrinterStatusSnapshot,
} from '../src/types/printer';
import type { StationLinkState } from '../src/types/station';
import type { TradeShowItem } from '../src/types/tradeShow';
import { mapDrawerDetail } from '../src/utils/drawerPorts';
import { isPrinterModelId, matchesCatalogItem } from '../src/utils/printerModels';
import { getTradeShowRowPresentation } from '../src/utils/tradeShowRow';

jest.mock('react-native-device-info', () => ({
  __esModule: true,
  default: { isEmulatorSync: () => true, getVersion: () => '1', getBuildNumber: () => '1' },
}));
jest.mock('../src/services/printer/PrinterService', () => ({ printerService: {} }));

const MCD = 'cashdrawers/mC-Connect Drawer';

const CONTROLLER: PrinterDescriptor = {
  interfaceType: 'lan',
  identifier: '00:11:62:00:00:10',
  model: 'mC_Connect_Drawer',
  macAddress: '00:11:62:00:00:10',
  ipAddress: null,
};

const STATUS: PrinterStatusSnapshot = {
  hasError: false,
  coverOpen: false,
  paperEmpty: false,
  paperNearEmpty: false,
  drawerOpenCloseSignal: false,
  paperPresent: undefined,
  drawer1OpenCloseSignal: false,
  drawer2OpenCloseSignal: undefined,
  drawer3OpenCloseSignal: true,
  drawer4OpenCloseSignal: undefined,
  drawer1OpenedMethod: undefined,
  drawer2OpenedMethod: undefined,
  externalDevice1Connected: true,
  externalDevice2Connected: false,
  externalDevice3Connected: true,
  externalDevice4Connected: false,
  detectedPaperWidth: undefined,
};

function controllerItem(printer: PrinterDescriptor | null = CONTROLLER): TradeShowItem {
  const product = getProductById(MCD);
  if (!product) {
    throw new Error('missing mC-Connect Drawer');
  }
  return {
    id: MCD,
    productId: MCD,
    category: product.category,
    kind: product.kind,
    name: product.item,
    type: product.type,
    image: product.image,
    printer,
    scale: null,
    scaleAutoConnect: false,
    scanner: null,
    scannerAutoConnect: false,
    drawerAutoConnect: false,
  };
}

function linkState(overrides: Partial<StationLinkState>): StationLinkState {
  return { ...IDLE_STATION, ...overrides };
}

const ports = (
  connected: (boolean | null)[],
  open: (boolean | null)[] = [null, null, null, null],
): StationLinkState['drawerPorts'] =>
  connected.map((value, index) => ({ connected: value, open: open[index] ?? null }));

describe('mC-Connect Drawer catalog entry', () => {
  it('is a cash-drawer-category product with its own device kind, image and features', () => {
    const product = getProductById(MCD);
    expect(product).toMatchObject({ category: 'cashdrawers', kind: 'drawerController' });
    expect(product?.model.modelNumber).toEqual(['39700000']);
    // Its own photo, not the "image not available" fallback.
    expect(getProductImage(product?.image ?? '')).not.toBe(getProductImage('missing-image'));
    expect(getFeatures('mC-Connect Drawer').length).toBeGreaterThan(3);
    // The other drawers are still plain drawers.
    expect(getProductById('cashdrawers/Max Series Cash Drawers - CD5')?.kind).toBe('cashDrawer');
  });

  it('matches only the mC-Connect Drawer model from discovery', () => {
    expect(isPrinterModelId('mC_Connect_Drawer')).toBe(true);
    expect(matchesCatalogItem('mC_Connect_Drawer', 'mC-Connect Drawer')).toBe(true);
    expect(matchesCatalogItem('mC_Print3', 'mC-Connect Drawer')).toBe(false);
    expect(matchesCatalogItem('mC_Connect_Drawer', 'Max Series Cash Drawers - CD5')).toBe(false);
  });

  it('pairing turns auto-connect on (it connects right away)', () => {
    const product = getProductById(MCD);
    useTradeShowStore.getState().clearAll();
    const id = product ? useTradeShowStore.getState().addProduct(product) : '';
    useTradeShowStore.getState().assignPrinter(id, CONTROLLER);
    expect(useTradeShowStore.getState().items[0]).toMatchObject({
      printer: CONTROLLER,
      drawerAutoConnect: true,
    });
    useTradeShowStore.getState().setDrawerAutoConnect(id, false);
    expect(useTradeShowStore.getState().items[0]?.drawerAutoConnect).toBe(false);
    useTradeShowStore.getState().clearAll();
  });
});

describe('drawer port signals', () => {
  it('reads channels 1–4 from the native detail object (null = not reported)', () => {
    expect(
      mapDrawerDetail({
        drawer1OpenCloseSignal: false,
        drawer2OpenCloseSignal: null,
        drawer3OpenCloseSignal: true,
        externalDevice1Connected: true,
        externalDevice2Connected: false,
        externalDevice3Connected: true,
        externalDevice4Connected: null,
      }),
    ).toEqual({
      open: [false, undefined, true, undefined],
      connected: [true, false, true, undefined],
    });
    expect(mapDrawerDetail(null)).toEqual({
      open: [undefined, undefined, undefined, undefined],
      connected: [undefined, undefined, undefined, undefined],
    });
  });
});

describe('mC-Connect Drawer held link', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('tracks plugged-in drawers from the open status, events and the status poll', async () => {
    let events: PrinterSessionEvents | null = null;
    let polled: PrinterStatusSnapshot = STATUS;
    const printers = {
      openSession: jest.fn(
        async (
          _descriptor: PrinterDescriptor,
          handlers: PrinterSessionEvents,
        ): Promise<PrinterResult<PrinterSessionInfo>> => {
          events = handlers;
          return { ok: true, value: { sessionId: 1, status: STATUS } };
        },
      ),
      closeSession: jest.fn(async () => undefined),
      getStatus: jest.fn(
        async (): Promise<PrinterResult<PrinterStatusSnapshot>> => ({ ok: true, value: polled }),
      ),
    };
    const manager = new StationConnectionManager(printers, {
      reconnectDelaysMs: [],
      scanFlushMs: 100,
      onScan: () => undefined,
      statusPollMs: 1_000,
    });
    await manager.connect(MCD, CONTROLLER, { inputDevice: false });
    expect(manager.getLink(MCD).drawerPorts).toEqual([
      { connected: true, open: false },
      { connected: false, open: null },
      { connected: true, open: true },
      { connected: false, open: null },
    ]);

    // A drawer is plugged into port 4: picked up by the next poll.
    polled = { ...STATUS, externalDevice4Connected: true, drawer4OpenCloseSignal: false };
    await jest.advanceTimersByTimeAsync(1_000);
    expect(manager.getLink(MCD).drawerPorts[3]).toEqual({ connected: true, open: false });

    // Drawer status event: port 1 unplugged, port 3 closed; unreported values are kept.
    const handlers = events as PrinterSessionEvents | null;
    handlers?.onDrawerDetail({
      open: [undefined, undefined, false, undefined],
      connected: [false, undefined, undefined, undefined],
    });
    expect(manager.getLink(MCD).drawerPorts).toEqual([
      { connected: false, open: false },
      { connected: false, open: null },
      { connected: true, open: false },
      { connected: true, open: false },
    ]);

    // No polling once disconnected.
    await manager.disconnect(MCD);
    printers.getStatus.mockClear();
    await jest.advanceTimersByTimeAsync(3_000);
    expect(printers.getStatus).not.toHaveBeenCalled();
  });
});

describe('mC-Connect Drawer row', () => {
  const present = (item: TradeShowItem, state?: StationLinkState) =>
    getTradeShowRowPresentation(item, 'ios', true, 'idle', 'DISCONNECTED', state);

  it('unpaired: Connect opens the search, no drawer lines, no Test Print', () => {
    const presentation = present(controllerItem(null));
    expect(presentation).toMatchObject({
      typeLabel: 'Cash Drawer Controller',
      connectionLabel: 'Not paired',
      showConnectButton: true,
      connectLabel: 'Connect',
      showPrintButton: false,
      showStatusButton: false,
      showOpenDrawerButton: false,
      drawerLines: [],
    });
  });

  it('paired but disconnected explains that drawers show once connected', () => {
    const presentation = present(controllerItem(), linkState({ status: 'disconnected' }));
    expect(presentation).toMatchObject({
      connectionLabel: 'Disconnected',
      connectLabel: 'Connect',
      note: 'Connect to see the drawers plugged into it',
      drawerLines: [],
    });
  });

  it('connected: one line per plugged-in drawer, each opening its own channel', () => {
    const presentation = present(
      controllerItem(),
      linkState({
        status: 'connected',
        drawerPorts: ports([true, false, true, null], [false, null, true, null]),
      }),
    );
    expect(presentation).toMatchObject({
      connectionLabel: 'Connected',
      connectLabel: 'Disconnect',
    });
    expect(presentation.drawerLines).toEqual([
      {
        channel: 1,
        name: 'Drawer 1',
        detail: 'Channel 1 · Closed',
        tone: 'connected',
        openEnabled: true,
      },
      {
        channel: 3,
        name: 'Drawer 3',
        detail: 'Channel 3 · Open',
        tone: 'pending',
        openEnabled: true,
      },
    ]);
  });

  it('shows all four channels when the device does not report which ports are used', () => {
    const presentation = present(
      controllerItem(),
      linkState({ status: 'connected', drawerPorts: ports([null, null, null, null]) }),
    );
    expect(presentation.drawerLines.map(line => line.channel)).toEqual([1, 2, 3, 4]);
    expect(presentation.drawerLines[0]?.detail).toBe('Channel 1');
  });

  it('asks to plug a drawer in when none is connected', () => {
    const presentation = present(
      controllerItem(),
      linkState({ status: 'connected', drawerPorts: ports([false, false, false, false]) }),
    );
    expect(presentation.drawerLines).toEqual([]);
    expect(presentation.note).toBe('Plug a cash drawer into the mC-Connect Drawer');
  });
});
