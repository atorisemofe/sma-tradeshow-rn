/**
 * Stations (v2.2): list entries/ordering, printer capabilities, store actions, the held-connection
 * manager (drawer signal, scanner-via-printer scans, auto-reconnect) and the card presentation.
 */
import { getProductById } from '../src/data/catalog';
import {
  IDLE_STATION,
  StationConnectionManager,
} from '../src/services/stations/StationConnectionManager';
import { createTradeShowItem, useTradeShowStore } from '../src/store/tradeShowStore';
import type {
  PrinterDescriptor,
  PrinterResult,
  PrinterSessionEvents,
  PrinterSessionInfo,
  PrinterStatusSnapshot,
} from '../src/types/printer';
import type { Station } from '../src/types/station';
import type { TradeShowItem } from '../src/types/tradeShow';
import { decodeBytes, splitScans } from '../src/utils/bytes';
import { findOtherDeviceUser } from '../src/utils/deviceUsage';
import { getStationCardPresentation } from '../src/utils/stationCard';
import {
  buildEntries,
  flattenEntries,
  hasBuiltInStationDrawer,
  nextStationName,
  normaliseStation,
  printerScannerStatus,
  supportsDkDrawer,
  supportsPrinterScanner,
} from '../src/utils/stations';

jest.mock('react-native-device-info', () => ({
  __esModule: true,
  default: { isEmulatorSync: () => true, getVersion: () => '1', getBuildNumber: () => '1' },
}));
jest.mock('../src/services/printer/PrinterService', () => ({ printerService: {} }));

const PRINTER: PrinterDescriptor = {
  interfaceType: 'lan',
  identifier: '00:11:62:00:00:03',
  model: 'mC_Print3',
  macAddress: '00:11:62:00:00:03',
  ipAddress: null,
};

function item(id: string, overrides: Partial<TradeShowItem> = {}): TradeShowItem {
  const product = getProductById(id);
  if (!product) {
    throw new Error(`missing product ${id}`);
  }
  return {
    id,
    productId: id,
    category: product.category,
    kind: product.kind,
    name: product.item,
    type: product.type,
    image: product.image,
    printer: null,
    scale: null,
    scaleAutoConnect: false,
    scanner: null,
    scannerAutoConnect: false,
    drawerAutoConnect: false,
    ...overrides,
  };
}

const MCP3 = 'printers/mC-Print3';
const MPOP = 'printers/mPOP®';
const SML200 = 'printers/SM-L200';
const TSP143III = 'printers/TSP143III';
const CD3 = 'cashdrawers/Value Series Cash Drawer - CD3';
const BSD40U = 'scanners/BSD-40U Desktop 1D/2D Barcode Scanner';
const SCALE = 'scales/mG-S1501 Precision POS Scale';

function station(overrides: Partial<Station> = {}): Station {
  return {
    id: 'station-1',
    name: 'Front counter',
    printerItemId: MCP3,
    drawerItemId: CD3,
    drawer2ItemId: null,
    scannerItemId: BSD40U,
    scannerMode: 'printer',
    autoConnect: false,
    ...overrides,
  };
}

const NO_PORTS = IDLE_STATION.drawerPorts;

const STATUS: PrinterStatusSnapshot = {
  hasError: false,
  coverOpen: false,
  paperEmpty: false,
  paperNearEmpty: false,
  drawerOpenCloseSignal: false,
  paperPresent: undefined,
  drawer1OpenCloseSignal: false,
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

describe('printer capabilities', () => {
  it('knows which printers have a DK port, a built-in drawer and scanner pass-through', () => {
    expect(supportsDkDrawer(item(MCP3))).toBe(true);
    expect(supportsDkDrawer(item('printers/mC-Label2'))).toBe(true);
    expect(supportsDkDrawer(item('printers/mC-Label3'))).toBe(true);
    expect(supportsDkDrawer(item(TSP143III))).toBe(true);
    expect(supportsDkDrawer(item(SML200))).toBe(false); // Mobile printer.
    expect(supportsDkDrawer(item(MPOP))).toBe(false);
    expect(hasBuiltInStationDrawer(item(MPOP))).toBe(true);

    for (const id of [
      MCP3,
      MPOP,
      'printers/mC-Print2',
      'printers/mC-Label2',
      'printers/mC-Label3',
      'printers/TSP143IV',
      'printers/TSP143IV SK',
    ]) {
      expect(supportsPrinterScanner(item(id))).toBe(true);
    }
    expect(supportsPrinterScanner(item(TSP143III))).toBe(false);
    expect(supportsPrinterScanner(item(SML200))).toBe(false);
  });

  it('uses the paired printer model when known', () => {
    const paired = item(TSP143III, { printer: { ...PRINTER, model: 'TSP100IIIW' } });
    expect(supportsDkDrawer(paired)).toBe(true);
    expect(supportsPrinterScanner(paired)).toBe(false);
  });

  it('normalises a station to what its printer supports', () => {
    const normalised = normaliseStation(station({ printerItemId: SML200 }), item(SML200));
    expect(normalised.drawerItemId).toBeNull();
    expect(normalised.scannerMode).toBe('direct');
    expect(normaliseStation(station(), item(MCP3))).toEqual(station());
  });
});

describe('list entries', () => {
  const items = [item(SCALE), item(MCP3), item(CD3), item(BSD40U)];

  it('shows a station card where its first product is, once', () => {
    expect(buildEntries(items, [station()])).toEqual([
      { kind: 'item', key: SCALE, itemId: SCALE },
      { kind: 'station', key: 'station-1', stationId: 'station-1' },
    ]);
  });

  it('flattens entries back to items with station members together', () => {
    const entries = buildEntries(items, [station()]).reverse();
    expect(flattenEntries(entries, items, [station()]).map(entry => entry.id)).toEqual([
      MCP3,
      CD3,
      BSD40U,
      SCALE,
    ]);
  });

  it('names new stations "Station N" without clashes', () => {
    expect(nextStationName([], 'Station')).toBe('Station 1');
    expect(nextStationName([station({ name: 'Station 2' })], 'Station')).toBe('Station 3');
  });
});

describe('store: stations', () => {
  const add = (id: string): void => {
    const product = getProductById(id);
    if (product) {
      useTradeShowStore.getState().addProduct(product);
    }
  };

  beforeEach(() => {
    useTradeShowStore.getState().clearAll();
    [MCP3, SCALE, CD3, BSD40U].forEach(add);
  });

  it('saves a station and keeps its products together', () => {
    useTradeShowStore.getState().saveStation(station());
    const { items, stations } = useTradeShowStore.getState();
    expect(stations).toHaveLength(1);
    expect(items.map(entry => entry.id)).toEqual([MCP3, CD3, BSD40U, SCALE]);
  });

  it('moves a product out of another station; a station losing its printer is deleted', () => {
    useTradeShowStore.getState().saveStation(station());
    add(MPOP);
    useTradeShowStore
      .getState()
      .saveStation(
        station({ id: 'station-2', name: 'Two', printerItemId: MPOP, drawerItemId: null }),
      );
    const { stations } = useTradeShowStore.getState();
    expect(stations.find(entry => entry.id === 'station-1')?.scannerItemId).toBeNull();
    expect(stations.find(entry => entry.id === 'station-2')?.scannerItemId).toBe(BSD40U);

    useTradeShowStore.getState().saveStation(station({ id: 'station-3', printerItemId: MPOP }));
    expect(useTradeShowStore.getState().stations.map(entry => entry.id)).not.toContain('station-2');
  });

  it('saves catalog picks and drops products the station no longer uses', () => {
    useTradeShowStore.getState().saveStation(station());
    const product = getProductById(MCP3);
    const taken = new Set(useTradeShowStore.getState().items.map(entry => entry.id));
    const second = product ? createTradeShowItem(product, taken) : null;
    expect(second?.id).toBe(`${MCP3}#2`);
    if (!second) {
      return;
    }
    // A second station with its own mC-Print3 (Station 1 keeps its printer).
    useTradeShowStore.getState().saveStation(
      station({
        id: 'station-2',
        name: 'Two',
        printerItemId: second.id,
        drawerItemId: null,
        scannerItemId: null,
      }),
      {
        newItems: [second],
      },
    );
    expect(useTradeShowStore.getState().stations.map(entry => entry.printerItemId)).toEqual([
      MCP3,
      second.id,
    ]);
    // Station 1 swaps its drawer out: the old drawer goes with it.
    useTradeShowStore
      .getState()
      .saveStation(station({ drawerItemId: null }), { removeItemIds: [CD3] });
    expect(useTradeShowStore.getState().items.some(entry => entry.id === CD3)).toBe(false);
  });

  it('removing products updates stations; clear removes stations', () => {
    useTradeShowStore.getState().saveStation(station());
    useTradeShowStore.getState().removeItem(CD3);
    expect(useTradeShowStore.getState().stations[0]?.drawerItemId).toBeNull();
    useTradeShowStore.getState().removeItem(MCP3);
    expect(useTradeShowStore.getState().stations).toHaveLength(0);
    useTradeShowStore.getState().saveStation(station({ printerItemId: SCALE }));
    useTradeShowStore.getState().clearAll();
    expect(useTradeShowStore.getState().stations).toHaveLength(0);
  });

  it('keeps a second drawer (channel 2) with the station (v2.3)', () => {
    const product = getProductById(CD3);
    const taken = new Set(useTradeShowStore.getState().items.map(entry => entry.id));
    const secondDrawer = product ? createTradeShowItem(product, taken) : null;
    if (!secondDrawer) {
      throw new Error('missing CD3');
    }
    expect(secondDrawer.id).toBe(`${CD3}#2`);
    useTradeShowStore
      .getState()
      .saveStation(station({ drawer2ItemId: secondDrawer.id }), { newItems: [secondDrawer] });
    const { items, stations } = useTradeShowStore.getState();
    expect(stations[0]).toMatchObject({ drawerItemId: CD3, drawer2ItemId: secondDrawer.id });
    expect(items.map(entry => entry.id)).toEqual([MCP3, CD3, secondDrawer.id, BSD40U, SCALE]);
    expect(buildEntries(items, stations).map(entry => entry.key)).toEqual(['station-1', SCALE]);

    // Removing the channel 2 drawer's row clears only that slot.
    useTradeShowStore.getState().removeItem(secondDrawer.id);
    expect(useTradeShowStore.getState().stations[0]).toMatchObject({
      drawerItemId: CD3,
      drawer2ItemId: null,
    });
  });

  it('a channel 2 drawer can be used without a channel 1 drawer; deleting removes it', () => {
    useTradeShowStore.getState().saveStation(station({ drawerItemId: null, drawer2ItemId: CD3 }));
    expect(useTradeShowStore.getState().stations[0]).toMatchObject({
      drawerItemId: null,
      drawer2ItemId: CD3,
    });
    useTradeShowStore.getState().deleteStation('station-1');
    expect(useTradeShowStore.getState().items.map(entry => entry.id)).toEqual([SCALE]);
  });

  it('upgrades v3 stations (no drawer2ItemId) and drops a duplicate channel 2 drawer', () => {
    const merge = useTradeShowStore.persist.getOptions().merge;
    const { items } = useTradeShowStore.getState();
    const legacy = { ...station(), drawer2ItemId: undefined };
    const merged = merge?.({ items, stations: [legacy] }, useTradeShowStore.getState());
    expect(merged?.stations[0]?.drawer2ItemId).toBeNull();
    // The same product in both drawer slots: channel 1 keeps it.
    const duplicate = merge?.(
      { items, stations: [station({ drawer2ItemId: CD3 })] },
      useTradeShowStore.getState(),
    );
    expect(duplicate?.stations[0]).toMatchObject({ drawerItemId: CD3, drawer2ItemId: null });
  });

  it('reorders entries (station cards move as one)', () => {
    useTradeShowStore.getState().saveStation(station());
    useTradeShowStore.getState().moveEntryDown('station-1');
    expect(useTradeShowStore.getState().items.map(entry => entry.id)).toEqual([
      SCALE,
      MCP3,
      CD3,
      BSD40U,
    ]);
    useTradeShowStore.getState().deleteStation('station-1');
    // A station's products belong to it: deleting the station removes them.
    expect(useTradeShowStore.getState().items.map(entry => entry.id)).toEqual([SCALE]);
  });
});

describe('scanner bytes', () => {
  it('decodes UTF-8 with a Latin-1 fallback', () => {
    expect(decodeBytes([0x41, 0x42, 0x43])).toBe('ABC');
    expect(decodeBytes([0xc3, 0xa9])).toBe('é');
    expect(decodeBytes([0xe9])).toBe('é'); // Invalid UTF-8 → Latin-1.
    expect(decodeBytes([-61, -87])).toBe('é'); // Android delivers signed bytes.
  });

  it('splits on CR / LF and keeps the unfinished rest', () => {
    expect(splitScans('123\r456\r\n78')).toEqual({ scans: ['123', '456'], rest: '78' });
    expect(splitScans('\r\n')).toEqual({ scans: [], rest: '' });
  });
});

describe('StationConnectionManager', () => {
  function fakePrinters() {
    let events: PrinterSessionEvents | null = null;
    const results: PrinterResult<PrinterSessionInfo>[] = [];
    let nextId = 0;
    const printers = {
      openSession: jest.fn(
        async (
          _descriptor: PrinterDescriptor,
          handlers: PrinterSessionEvents,
        ): Promise<PrinterResult<PrinterSessionInfo>> => {
          events = handlers;
          return results.shift() ?? { ok: true, value: { sessionId: ++nextId, status: STATUS } };
        },
      ),
      closeSession: jest.fn(async () => undefined),
    };
    return { printers, results, events: () => events };
  }

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('connects, tracks the drawer and turns input-device bytes into scans', async () => {
    const fake = fakePrinters();
    const scans: string[] = [];
    const manager = new StationConnectionManager(fake.printers, {
      reconnectDelaysMs: [1_000],
      scanFlushMs: 100,
      onScan: data => scans.push(data),
    });
    const result = await manager.connect('s1', PRINTER, { inputDevice: true });
    expect(result.ok).toBe(true);
    expect(manager.getLink('s1')).toMatchObject({ status: 'connected', drawerOpen: false });

    fake.events()?.onDrawerSignal(true);
    expect(manager.getLink('s1').drawerOpen).toBe(true);

    fake.events()?.onInputData([0x31, 0x32]);
    fake.events()?.onInputData([0x33, 0x0d, 0x34]);
    expect(scans).toEqual(['123']);
    jest.advanceTimersByTime(150); // "4" had no terminator: flushed after the pause.
    expect(scans).toEqual(['123', '4']);
    expect(manager.getLink('s1').inputDeviceConnected).toBe(true);

    fake.events()?.onInputDeviceDisconnected();
    expect(printerScannerStatus(manager.getLink('s1'))).toBe('DISCONNECTED');

    await manager.disconnect('s1');
    expect(fake.printers.closeSession).toHaveBeenCalled();
    expect(manager.getLink('s1').status).toBe('disconnected');
  });

  it('reconnects after a drop, then gives up', async () => {
    const fake = fakePrinters();
    const manager = new StationConnectionManager(fake.printers, {
      reconnectDelaysMs: [1_000],
      scanFlushMs: 100,
      onScan: () => undefined,
    });
    await manager.connect('s1', PRINTER, { inputDevice: false });
    fake.events()?.onConnectionLost({ code: 'communication', detail: 'down' });
    expect(manager.getLink('s1').status).toBe('reconnecting');

    fake.results.push({ ok: false, error: { code: 'notFound', detail: 'still down' } });
    await jest.advanceTimersByTimeAsync(1_000);
    expect(fake.printers.openSession).toHaveBeenCalledTimes(2);
    expect(manager.getLink('s1').status).toBe('disconnected'); // Out of attempts.
  });

  it('a failed first connect reports failed', async () => {
    const fake = fakePrinters();
    fake.results.push({ ok: false, error: { code: 'inUse', detail: 'busy' } });
    const manager = new StationConnectionManager(fake.printers, {
      reconnectDelaysMs: [1_000],
      scanFlushMs: 100,
      onScan: () => undefined,
    });
    const result = await manager.connect('s1', PRINTER, { inputDevice: false });
    expect(result.ok).toBe(false);
    expect(manager.getLink('s1')).toMatchObject({ status: 'failed', errorCode: 'inUse' });
  });
});

describe('station card presentation', () => {
  const items = [item(MCP3, { printer: PRINTER }), item(CD3), item(BSD40U)];

  it('shows drawer state and scanner-via-printer status while connected', () => {
    const presentation = getStationCardPresentation(
      station(),
      items,
      {
        status: 'connected',
        drawerOpen: false,
        drawer2Open: null,
        drawerPorts: NO_PORTS,
        inputDeviceConnected: true,
        errorCode: null,
      },
      'DISCONNECTED',
      'ios',
    );
    expect(presentation).toMatchObject({
      statusLabel: 'Connected',
      isActive: true,
      connectLabel: 'Disconnect',
    });
    expect(presentation.printer?.detail).toContain('LAN');
    expect(presentation.drawers).toEqual([
      expect.objectContaining({
        channel: 1,
        detail: 'DK port · Channel 1 · Closed',
        openEnabled: true,
      }),
    ]);
    expect(presentation.scanner).toMatchObject({ viaPrinter: true, outputEnabled: true });
  });

  it('paired but not connected: printer and drawer actions wait for Connect', () => {
    const presentation = getStationCardPresentation(
      station(),
      items,
      {
        status: 'idle',
        drawerOpen: null,
        drawer2Open: null,
        drawerPorts: NO_PORTS,
        inputDeviceConnected: null,
        errorCode: null,
      },
      'DISCONNECTED',
      'ios',
    );
    expect(presentation).toMatchObject({ statusLabel: 'Disconnected', connectLabel: 'Connect' });
    expect(presentation.printer?.actionsEnabled).toBe(false);
    expect(presentation.drawers[0]?.openEnabled).toBe(false);
    expect(presentation.scanner).toMatchObject({
      detail: 'Via printer · Connect the station',
      tone: 'neutral',
      outputEnabled: false,
    });
  });

  it('asks to pair the printer first, and flags a direct scanner that needs pairing', () => {
    const presentation = getStationCardPresentation(
      station({
        scannerMode: 'direct',
        scannerItemId: 'scanners/BSH-32B Wireless 1D/2D Bluetooth Barcode Scanner',
      }),
      [item(MCP3), item(CD3), item('scanners/BSH-32B Wireless 1D/2D Bluetooth Barcode Scanner')],
      {
        status: 'idle',
        drawerOpen: null,
        drawer2Open: null,
        drawerPorts: NO_PORTS,
        inputDeviceConnected: null,
        errorCode: null,
      },
      'DISCONNECTED',
      'ios',
    );
    expect(presentation.statusLabel).toBe('Printer not paired');
    expect(presentation.drawers[0]?.openEnabled).toBe(false);
    expect(presentation.scanner).toMatchObject({ needsPairing: true, outputEnabled: false });
  });

  it('mPOP stations show the built-in drawer', () => {
    const presentation = getStationCardPresentation(
      station({ printerItemId: MPOP, drawerItemId: null, scannerItemId: null }),
      [item(MPOP, { printer: { ...PRINTER, model: 'mPOP' } })],
      {
        status: 'connected',
        drawerOpen: true,
        drawer2Open: null,
        drawerPorts: NO_PORTS,
        inputDeviceConnected: null,
        errorCode: null,
      },
      'DISCONNECTED',
      'android',
    );
    expect(presentation.drawers).toEqual([
      expect.objectContaining({ item: null, channel: 1, detail: 'Built-in · Open' }),
    ]);
  });
});

describe('same device paired twice', () => {
  it('names where else a device is paired', () => {
    const items = [
      item(MCP3, { printer: PRINTER }),
      item(SCALE),
      { ...item(MCP3, { printer: PRINTER }), id: `${MCP3}#2` },
    ];
    const stations = [station({ drawerItemId: null, scannerItemId: null })];
    expect(
      findOtherDeviceUser(items, stations, `${MCP3}#2`, {
        kind: 'printer',
        identifier: PRINTER.identifier,
      }),
    ).toBe('Front counter (mC-Print3)');
    expect(
      findOtherDeviceUser(items, [], `${MCP3}#2`, {
        kind: 'printer',
        identifier: PRINTER.identifier,
      }),
    ).toBe('the mC-Print3 row');
    expect(findOtherDeviceUser(items, [], SCALE, { kind: 'scale', id: 'S1' })).toBeNull();
  });
});

describe('second cash drawer (channel 2, v2.3)', () => {
  const items = [item(MCP3, { printer: PRINTER }), item(CD3), { ...item(CD3), id: `${CD3}#2` }];
  const twoDrawers = station({ drawer2ItemId: `${CD3}#2`, scannerItemId: null });

  it('shows one line per drawer, labelled by channel', () => {
    const presentation = getStationCardPresentation(
      twoDrawers,
      items,
      {
        status: 'connected',
        drawerOpen: true,
        drawer2Open: null,
        drawerPorts: NO_PORTS,
        inputDeviceConnected: null,
        errorCode: null,
      },
      'DISCONNECTED',
      'ios',
    );
    expect(presentation.drawers).toEqual([
      expect.objectContaining({
        channel: 1,
        detail: 'DK port · Channel 1 · Open',
        tone: 'pending',
      }),
      // The printer doesn't report channel 2: no state, Open still works.
      expect.objectContaining({
        channel: 2,
        detail: 'DK port · Channel 2',
        tone: 'neutral',
        openEnabled: true,
      }),
    ]);
  });

  it('shows the channel 2 state when the printer reports it', () => {
    const presentation = getStationCardPresentation(
      twoDrawers,
      items,
      {
        status: 'connected',
        drawerOpen: false,
        drawer2Open: false,
        drawerPorts: NO_PORTS,
        inputDeviceConnected: null,
        errorCode: null,
      },
      'DISCONNECTED',
      'ios',
    );
    expect(presentation.drawers[1]).toMatchObject({
      detail: 'DK port · Channel 2 · Closed',
      tone: 'connected',
    });
  });

  it('drops both drawers on printers without a DK port', () => {
    const normalised = normaliseStation(twoDrawers, item(SML200));
    expect(normalised).toMatchObject({ drawerItemId: null, drawer2ItemId: null });
    expect(normaliseStation(twoDrawers, item(MPOP))).toMatchObject({ drawer2ItemId: null });
    expect(normaliseStation(twoDrawers, item(TSP143III))).toMatchObject({
      drawer2ItemId: `${CD3}#2`,
    });
  });

  it('tracks the channel 2 signal from the detailed drawer status', async () => {
    let events: PrinterSessionEvents | null = null;
    const printers = {
      openSession: jest.fn(
        async (
          _descriptor: PrinterDescriptor,
          handlers: PrinterSessionEvents,
        ): Promise<PrinterResult<PrinterSessionInfo>> => {
          events = handlers;
          return {
            ok: true,
            value: { sessionId: 1, status: { ...STATUS, drawer2OpenCloseSignal: false } },
          };
        },
      ),
      closeSession: jest.fn(async () => undefined),
    };
    const manager = new StationConnectionManager(printers, {
      reconnectDelaysMs: [],
      scanFlushMs: 100,
      onScan: () => undefined,
    });
    await manager.connect('s1', PRINTER, { inputDevice: false });
    expect(manager.getLink('s1')).toMatchObject({ drawerOpen: false, drawer2Open: false });

    const handlers = events as PrinterSessionEvents | null;
    handlers?.onDrawerDetail({
      open: [true, true, undefined, undefined],
      connected: [undefined, undefined, undefined, undefined],
    });
    // Channel 1 keeps following the drawer sensor event, not the detail.
    expect(manager.getLink('s1')).toMatchObject({ drawerOpen: false, drawer2Open: true });
    handlers?.onDrawerDetail({
      open: [undefined, undefined, undefined, undefined],
      connected: [undefined, undefined, undefined, undefined],
    });
    expect(manager.getLink('s1').drawer2Open).toBe(true);
  });
});
