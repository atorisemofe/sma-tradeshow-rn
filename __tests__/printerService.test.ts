/**
 * PrinterService tests with a fake react-native-star-io10.
 * Covers the review findings: null detail fields, discovery cancellation, error mapping, locking.
 */
import type { PrinterDescriptor } from '../src/types/printer';

type FoundHandler = (printer: unknown) => void;

const mockState = {
  managers: [] as MockManager[],
  openCalls: 0,
  concurrentOpen: 0,
  maxConcurrentOpen: 0,
  nextOpenError: null as Error | null,
  statusDetail: {} as Record<string, unknown>,
  printCalls: 0,
  statusCalls: 0,
  closeCalls: 0,
  /** Delegates of the most recently created printer (held sessions). */
  lastDelegates: null as null | {
    printer: Record<string, unknown>;
    drawer: Record<string, unknown>;
    input: Record<string, unknown>;
  },
};

class MockManager {
  discoveryTime = 0;
  onPrinterFound: FoundHandler = () => undefined;
  onDiscoveryFinished: () => void = () => undefined;
  started = false;
  stopped = false;
  async startDiscovery(): Promise<void> {
    this.started = true;
  }
  async stopDiscovery(): Promise<void> {
    this.stopped = true;
  }
}

jest.mock('react-native-star-io10', () => {
  class MockError extends Error {}
  class MockInUseError extends MockError {}
  class MockUnprintableError extends MockError {
    status: unknown;
    constructor(message: string, status: unknown) {
      super(message);
      this.status = status;
    }
  }
  const InterfaceType = {
    Lan: 'Lan',
    Bluetooth: 'Bluetooth',
    BluetoothLE: 'BluetoothLE',
    Usb: 'Usb',
    Unknown: 'Unknown',
  };
  class StarConnectionSettings {
    interfaceType = 'Unknown';
    identifier = '';
  }
  class StarPrinter {
    openTimeout = 0;
    connectionSettings: StarConnectionSettings;
    printerDelegate: Record<string, unknown> = {};
    drawerDelegate: Record<string, unknown> = {};
    inputDeviceDelegate: Record<string, unknown> = {};
    constructor(settings: StarConnectionSettings) {
      this.connectionSettings = settings;
      mockState.lastDelegates = {
        printer: this.printerDelegate,
        drawer: this.drawerDelegate,
        input: this.inputDeviceDelegate,
      };
    }
    async open(): Promise<void> {
      mockState.openCalls += 1;
      if (mockState.nextOpenError) {
        const error = mockState.nextOpenError;
        mockState.nextOpenError = null;
        throw error;
      }
      mockState.concurrentOpen += 1;
      mockState.maxConcurrentOpen = Math.max(mockState.maxConcurrentOpen, mockState.concurrentOpen);
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    async getStatus(): Promise<unknown> {
      mockState.statusCalls += 1;
      return {
        hasError: false,
        coverOpen: false,
        paperEmpty: false,
        paperNearEmpty: false,
        drawerOpenCloseSignal: false,
        detail: mockState.statusDetail,
      };
    }
    async print(): Promise<void> {
      mockState.printCalls += 1;
    }
    async close(): Promise<void> {
      mockState.closeCalls += 1;
      mockState.concurrentOpen = Math.max(0, mockState.concurrentOpen - 1);
    }
    async dispose(): Promise<void> {}
  }
  return {
    __esModule: true,
    InterfaceType,
    DrawerOpenedMethod: { ByHand: 'ByHand', ByCommand: 'ByCommand' },
    StarConnectionSettings,
    StarPrinter,
    StarDeviceDiscoveryManagerFactory: {
      create: async () => {
        const manager = new MockManager();
        mockState.managers.push(manager);
        return manager;
      },
    },
    StarIO10Error: MockError,
    StarIO10InUseError: MockInUseError,
    StarIO10UnprintableError: MockUnprintableError,
    StarIO10NotFoundError: class extends MockError {},
    StarIO10CommunicationError: class extends MockError {},
    StarIO10UnsupportedModelError: class extends MockError {},
    StarIO10IllegalDeviceStateError: class extends MockError {},
    StarIO10InvalidOperationError: class extends MockError {},
    StarIO10ArgumentError: class extends MockError {},
    StarXpandCommand: {},
  };
});

jest.mock('react-native-star-io10/package.json', () => ({ version: '1.14.0' }));
jest.mock('../src/services/printer/receipts/commandBuilder', () => ({
  buildReceiptCommands: async () => '{}',
  buildDrawerCommands: async () => '{}',
}));

import { PrinterService } from '../src/services/printer/PrinterService';

const PRINTER: PrinterDescriptor = {
  interfaceType: 'lan',
  identifier: '00:11:62:00:00:01',
  model: 'mC_Label3',
  macAddress: '00:11:62:00:00:01',
  ipAddress: null,
};

function fakeDiscoveredPrinter(identifier: string) {
  return {
    connectionSettings: { interfaceType: 'Lan', identifier },
    information: {
      model: 'mC_Print3',
      detail: { lan: { macAddress: identifier, ipAddress: '10.0.0.2' } },
    },
  };
}

beforeEach(() => {
  mockState.managers = [];
  mockState.openCalls = 0;
  mockState.concurrentOpen = 0;
  mockState.maxConcurrentOpen = 0;
  mockState.nextOpenError = null;
  mockState.statusDetail = {};
  mockState.printCalls = 0;
  mockState.closeCalls = 0;
  mockState.lastDelegates = null;
});

describe('PrinterService held sessions (stations)', () => {
  const events = () => ({
    onConnectionLost: jest.fn(),
    onDrawerSignal: jest.fn(),
    onDrawerDetail: jest.fn(),
    onInputDeviceConnected: jest.fn(),
    onInputDeviceDisconnected: jest.fn(),
    onInputData: jest.fn(),
  });

  it('holds the printer open and runs jobs on the held connection', async () => {
    const service = new PrinterService();
    const handlers = events();
    const opened = await service.openSession(PRINTER, handlers, { inputDevice: true });
    expect(opened.ok).toBe(true);
    expect(service.hasSession(PRINTER)).toBe(true);
    expect(mockState.openCalls).toBe(1);

    await service.openDrawer(PRINTER, 1);
    await service.getStatus(PRINTER);
    expect(mockState.openCalls).toBe(1); // No new connection per job.
    expect(mockState.closeCalls).toBe(0);

    await service.closeSession(PRINTER);
    expect(service.hasSession(PRINTER)).toBe(false);
    expect(mockState.closeCalls).toBe(1);
  });

  it('forwards drawer and input-device events, and reports a lost connection once', async () => {
    const service = new PrinterService();
    const handlers = events();
    await service.openSession(PRINTER, handlers, { inputDevice: true });
    const delegates = mockState.lastDelegates;
    (delegates?.drawer.onOpenCloseSignalSwitched as (open: boolean) => void)(true);
    (delegates?.input.onConnected as () => void)();
    (delegates?.input.onDataReceived as (data: number[]) => void)([0x41, 0x0d]);
    expect(handlers.onDrawerSignal).toHaveBeenCalledWith(true);
    // Detailed drawer status arrives as the native plain object; unsupported fields are null.
    (delegates?.drawer.onStatusChanged as (detail: unknown) => void)({
      drawer1OpenCloseSignal: false,
      drawer2OpenCloseSignal: true,
    });
    (delegates?.drawer.onStatusChanged as (detail: unknown) => void)({
      drawer1OpenCloseSignal: true,
      drawer2OpenCloseSignal: null,
    });
    expect(handlers.onDrawerDetail).toHaveBeenNthCalledWith(1, {
      open: [false, true, undefined, undefined],
      connected: [undefined, undefined, undefined, undefined],
    });
    expect(handlers.onDrawerDetail).toHaveBeenNthCalledWith(2, {
      open: [true, undefined, undefined, undefined],
      connected: [undefined, undefined, undefined, undefined],
    });
    expect(handlers.onInputDeviceConnected).toHaveBeenCalled();
    expect(handlers.onInputData).toHaveBeenCalledWith([0x41, 0x0d]);

    const lost = delegates?.printer.onCommunicationError as (error: Error) => void;
    lost(new Error('link down'));
    lost(new Error('again'));
    expect(handlers.onConnectionLost).toHaveBeenCalledTimes(1);
    expect(service.hasSession(PRINTER)).toBe(false);
  });

  it('a second open replaces the first session inside the lock; stale ids close nothing', async () => {
    const service = new PrinterService();
    const first = await service.openSession(PRINTER, events(), { inputDevice: false });
    const second = await service.openSession(PRINTER, events(), { inputDevice: false });
    expect(mockState.closeCalls).toBe(1); // First session closed before the second opened.
    expect(first.ok && second.ok && first.value.sessionId !== second.value.sessionId).toBe(true);
    if (first.ok) {
      await service.closeSession(PRINTER, first.value.sessionId); // Stale: leaves the new one.
    }
    expect(service.hasSession(PRINTER)).toBe(true);
    await service.closeSession(PRINTER);
    expect(service.hasSession(PRINTER)).toBe(false);
  });

  it('does not listen for input devices unless asked', async () => {
    const service = new PrinterService();
    await service.openSession(PRINTER, events(), { inputDevice: false });
    expect(mockState.lastDelegates?.input.onDataReceived).toBeUndefined();
  });
});

describe('PrinterService', () => {
  it('normalises null status detail fields to undefined', async () => {
    mockState.statusDetail = {
      paperPresent: null,
      externalDevice1Connected: null,
      detectedPaperWidth: null,
      drawer1OpenedMethod: 'ByCommand',
    };
    const result = await new PrinterService().getStatus(PRINTER);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.paperPresent).toBeUndefined();
      expect(result.value.externalDevice1Connected).toBeUndefined();
      expect(result.value.detectedPaperWidth).toBeUndefined();
      expect(result.value.drawer1OpenedMethod).toBe('byCommand');
    }
  });

  it('discovers, de-duplicates and resolves when the SDK finishes', async () => {
    const service = new PrinterService();
    const onFound = jest.fn();
    const pending = service.discoverPrinters({ interfaces: ['lan'], timeoutMs: 1000, onFound });
    await new Promise(resolve => setTimeout(resolve, 0));
    const manager = mockState.managers[0];
    expect(manager?.started).toBe(true);
    manager?.onPrinterFound(fakeDiscoveredPrinter('AA'));
    manager?.onPrinterFound(fakeDiscoveredPrinter('AA'));
    manager?.onPrinterFound(fakeDiscoveredPrinter('BB'));
    manager?.onDiscoveryFinished();
    const result = await pending;
    expect(result.ok && result.value.map(p => p.identifier)).toEqual(['AA', 'BB']);
    expect(onFound).toHaveBeenCalledTimes(2);
  });

  it('stopDiscovery resolves a running discovery with what was found', async () => {
    const service = new PrinterService();
    const pending = service.discoverPrinters({ interfaces: ['lan'], timeoutMs: 1000 });
    await new Promise(resolve => setTimeout(resolve, 0));
    mockState.managers[0]?.onPrinterFound(fakeDiscoveredPrinter('AA'));
    await service.stopDiscovery();
    const result = await pending;
    expect(mockState.managers[0]?.stopped).toBe(true);
    expect(result.ok && result.value).toHaveLength(1);
  });

  it('a stale discovery cannot clobber a newer one', async () => {
    const service = new PrinterService();
    const first = service.discoverPrinters({ interfaces: ['lan'], timeoutMs: 1000 });
    await new Promise(resolve => setTimeout(resolve, 0));
    const second = service.discoverPrinters({ interfaces: ['lan'], timeoutMs: 1000 });
    await first; // stopped by the second call
    await new Promise(resolve => setTimeout(resolve, 0));
    const secondManager = mockState.managers[1];
    secondManager?.onPrinterFound(fakeDiscoveredPrinter('CC'));
    // The second run must still be stoppable after the first one settled.
    await service.stopDiscovery();
    const result = await second;
    expect(secondManager?.stopped).toBe(true);
    expect(result.ok && result.value.map(p => p.identifier)).toEqual(['CC']);
  });

  it('maps SDK errors to typed results and never throws', async () => {
    const sdk = jest.requireMock<{ StarIO10InUseError: new (message: string) => Error }>(
      'react-native-star-io10',
    );
    mockState.nextOpenError = new sdk.StarIO10InUseError('busy');
    const result = await new PrinterService().print(PRINTER, {
      kind: 'sampleReceipt',
      receipt: 'retail',
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('inUse');
    }
  });

  it('serialises operations on the same printer', async () => {
    const service = new PrinterService();
    await Promise.all([
      service.getStatus(PRINTER),
      service.getStatus(PRINTER),
      service.openDrawer(PRINTER, 1),
    ]);
    expect(mockState.openCalls).toBe(3);
    expect(mockState.maxConcurrentOpen).toBe(1);
  });

  it('connectDrawer only opens the CD5 connection (no print, no status, drawer stays shut)', async () => {
    const drawer: PrinterDescriptor = {
      interfaceType: 'usb',
      identifier: 'CD5-SERIAL-01',
      model: 'CD5',
      macAddress: null,
      ipAddress: null,
    };
    const before = {
      open: mockState.openCalls,
      print: mockState.printCalls,
      status: mockState.statusCalls,
    };
    const result = await new PrinterService().connectDrawer(drawer);
    expect(result.ok).toBe(true);
    expect(mockState.openCalls).toBe(before.open + 1);
    expect(mockState.printCalls).toBe(before.print);
    expect(mockState.statusCalls).toBe(before.status);
  });
});
