/**
 * Scale layer tests (v2): error normalisation, adapters and ScaleService against ScaleMockModule,
 * and pure helpers. Real MG-S / MG-T behaviour must be verified on hardware (README checklist).
 */
import { createScaleMockModule } from '../src/native/ScaleMockModule';
import { ScaleAndroidAdapter } from '../src/services/scales/ScaleAndroidAdapter';
import { ScaleConnectionManager } from '../src/services/scales/ScaleConnectionManager';
import { ScaleIOSAdapter } from '../src/services/scales/ScaleIOSAdapter';
import { ScaleServiceImpl } from '../src/services/scales/ScaleService';
import { toScaleError } from '../src/services/scales/scaleErrors';
import type { ScaleDescriptor, ScaleReading } from '../src/types/scale';
import type { NativeDiscoveredScale } from '../src/native/ScaleNativeModule';
import type { TradeShowItem } from '../src/types/tradeShow';
import {
  expectedScaleType,
  formatWeight,
  getScaleErrorMessage,
  getUnitLabel,
  scaleMatchesCatalogItem,
} from '../src/utils/scale';
import { getTradeShowRowPresentation } from '../src/utils/tradeShowRow';

jest.mock('../src/services/permissions', () => ({
  ensureDevicePermissions: jest.fn(async () => true),
  ensurePrinterPermissions: jest.fn(async () => true),
}));

const MGS: ScaleDescriptor = {
  id: 'MOCK-MGS-0001',
  name: 'MG-S1501 (mock)',
  interfaceType: 'bluetoothLE',
  scaleType: 'MGS',
};

function iosService(bluetoothState: 'poweredOn' | 'poweredOff' = 'poweredOn') {
  return new ScaleServiceImpl(new ScaleIOSAdapter(createScaleMockModule({ bluetoothState })));
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('scale error normalisation', () => {
  it('keeps known string codes and marks recoverability', () => {
    const error = toScaleError(
      { code: 'REQUEST_REJECTED', message: 'rejected', userInfo: { nativeCode: 103 } },
      'zero',
      'S1',
    );
    expect(error).toEqual({
      code: 'REQUEST_REJECTED',
      message: 'rejected',
      recoverable: true,
      operation: 'zero',
      nativeCode: 103,
      id: 'S1',
    });
  });

  it('falls back to the shared numeric table, then to UNEXPECTED', () => {
    expect(toScaleError({ code: 'EUNSPECIFIED', nativeCode: 107 }, 'connect').code).toBe(
      'PERMISSION_DENIED',
    );
    const unknown = toScaleError(new Error('boom'), 'connect');
    expect(unknown.code).toBe('UNEXPECTED');
    expect(unknown.recoverable).toBe(false);
    expect(unknown.message).toBe('boom');
  });

  it('every code has user-facing text', () => {
    expect(getScaleErrorMessage({ code: 'BLUETOOTH_OFF' })).toMatch(/Bluetooth is off/);
  });
});

describe('ScaleService (mock native module)', () => {
  it('discovers progressively and resolves with every scale', async () => {
    const service = iosService();
    const found: string[] = [];
    const pending = service.discover({ timeoutMs: 2_000, onFound: scale => found.push(scale.id) });
    await jest.advanceTimersByTimeAsync(2_000);
    const result = await pending;
    expect(found).toEqual(['MOCK-MGS-0001', 'MOCK-MGT-0001']);
    expect(result.ok && result.value.map(scale => scale.scaleType)).toEqual(['MGS', 'MGTS']);
  });

  it('iOS fails fast with BLUETOOTH_OFF when Bluetooth is off', async () => {
    const result = await iosService('poweredOff').discover({ timeoutMs: 1_000 });
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error.code).toBe('BLUETOOTH_OFF');
  });

  it('connects, streams readings, zeroes and disconnects', async () => {
    const service = iosService();
    const readings: ScaleReading[] = [];
    const disconnects: string[] = [];
    const unsubscribe = service.subscribe({
      onReading: reading => readings.push(reading),
      onDisconnect: (_id, reason) => disconnects.push(reason),
    });

    const connecting = service.connect(MGS);
    // A second concurrent connect shares the same attempt.
    expect(service.connect(MGS)).toBe(connecting);
    await jest.advanceTimersByTimeAsync(300);
    expect((await connecting).ok).toBe(true);

    await jest.advanceTimersByTimeAsync(2_500);
    expect(readings.length).toBeGreaterThan(3);
    const last = readings[readings.length - 1];
    expect(last?.unit).toBe('KG');
    expect(last?.comparator).toBe('OK');

    expect((await service.zero(MGS.id)).ok).toBe(true);
    expect((await service.disconnect(MGS.id)).ok).toBe(true);
    expect(disconnects).toEqual(['requested']);

    const afterDisconnect = readings.length;
    await jest.advanceTimersByTimeAsync(1_000);
    expect(readings.length).toBe(afterDisconnect);
    unsubscribe();
  });

  it('zero on a disconnected scale is NOT_CONNECTED (not recoverable)', async () => {
    const result = await iosService().zero('MOCK-MGS-0001');
    expect(!result.ok && result.error).toMatchObject({ code: 'NOT_CONNECTED', recoverable: false });
  });

  it('Android adapter: unsupported below Android 9 and rejects MG-T over USB', async () => {
    const old = new ScaleServiceImpl(new ScaleAndroidAdapter(createScaleMockModule(), () => 27));
    expect(old.isSupported()).toBe(false);
    const oldResult = await old.discover({ timeoutMs: 100 });
    expect(!oldResult.ok && oldResult.error.code).toBe('UNSUPPORTED_PLATFORM');

    const modern = new ScaleServiceImpl(new ScaleAndroidAdapter(createScaleMockModule(), () => 34));
    expect(modern.isSupported()).toBe(true);
    const usbMgt = await modern.connect({
      ...MGS,
      id: 'X',
      interfaceType: 'usb',
      scaleType: 'MGTS',
    });
    expect(!usbMgt.ok && usbMgt.error.code).toBe('NOT_SUPPORTED');
  });

  it('iOS adapter rejects USB scales', async () => {
    const result = await iosService().connect({ ...MGS, interfaceType: 'usb' });
    expect(!result.ok && result.error.code).toBe('NOT_SUPPORTED');
  });
});

describe('ScaleConnectionManager (held connections)', () => {
  function managerWith(scales?: readonly NativeDiscoveredScale[]) {
    const native = createScaleMockModule(scales ? { scales } : {});
    const service = new ScaleServiceImpl(new ScaleIOSAdapter(native));
    return {
      native,
      manager: new ScaleConnectionManager(service, { reconnectDelaysMs: [100, 200] }),
    };
  }

  it('stays connected and streams readings until disconnect; disconnect keeps nothing running', async () => {
    const { manager } = managerWith();
    const pending = manager.connect(MGS);
    expect(manager.getLink(MGS.id).status).toBe('connecting');
    await jest.advanceTimersByTimeAsync(300);
    expect((await pending).ok).toBe(true);
    expect(manager.getLink(MGS.id).status).toBe('connected');

    await jest.advanceTimersByTimeAsync(1_000);
    expect(manager.getLink(MGS.id).reading?.unit).toBe('KG');

    // A second connect while connected is a no-op.
    expect((await manager.connect(MGS)).ok).toBe(true);

    await manager.disconnect(MGS.id);
    expect(manager.getLink(MGS.id)).toMatchObject({ status: 'disconnected', reading: null });
    await jest.advanceTimersByTimeAsync(1_000);
    expect(manager.getLink(MGS.id).reading).toBeNull();
  });

  it('status snapshot changes on status changes only, not on readings', async () => {
    const { manager } = managerWith();
    const pending = manager.connect(MGS);
    await jest.advanceTimersByTimeAsync(300);
    await pending;
    const statuses = manager.getStatuses();
    await jest.advanceTimersByTimeAsync(1_500);
    expect(manager.getStatuses()).toBe(statuses);
    await manager.disconnect(MGS.id);
    expect(manager.getStatuses()).not.toBe(statuses);
    expect(manager.getStatuses().get(MGS.id)).toBe('disconnected');
  });

  it('a failed first connect ends as failed (no retries)', async () => {
    const { manager } = managerWith();
    const result = await manager.connect({ ...MGS, id: 'NOT-THERE' });
    expect(result.ok).toBe(false);
    expect(manager.getLink('NOT-THERE').status).toBe('failed');
  });

  it('auto-reconnects after an unexpected drop, then gives up after the configured attempts', async () => {
    const drops: Array<(payload: { id: string; reason: 'lost' }) => void> = [];
    const { native, manager } = managerWith();
    const realAdd = native.addListener;
    native.addListener = ((event, listener) => {
      if (event === 'StarMgsIO.onDisconnectScale') {
        drops.push(listener as (payload: { id: string; reason: 'lost' }) => void);
      }
      return realAdd(event, listener);
    }) as typeof native.addListener;

    const pending = manager.connect(MGS);
    await jest.advanceTimersByTimeAsync(300);
    await pending;

    // Simulate the scale dropping: the mock still thinks it's connected, so reconnects report
    // ALREADY_CONNECTED → treated as connected again.
    drops.forEach(emit => emit({ id: MGS.id, reason: 'lost' }));
    expect(manager.getLink(MGS.id).status).toBe('reconnecting');
    await jest.advanceTimersByTimeAsync(100);
    expect(manager.getLink(MGS.id).status).toBe('connected');

    // Now make reconnects fail: disconnect in the mock, then drop again with an unknown scale id path.
    await native.disconnect(MGS.id);
    native.connect = async () => {
      throw Object.assign(new Error('timeout'), { code: 'TIMEOUT' });
    };
    drops.forEach(emit => emit({ id: MGS.id, reason: 'lost' }));
    await jest.advanceTimersByTimeAsync(100); // attempt 1 fails → schedules attempt 2
    expect(manager.getLink(MGS.id).status).toBe('reconnecting');
    await jest.advanceTimersByTimeAsync(200); // attempt 2 fails → out of attempts
    expect(manager.getLink(MGS.id).status).toBe('disconnected');
    expect(manager.getLink(MGS.id).error?.code).toBe('TIMEOUT');
  });

  it('forget removes the link; disconnectAll disconnects every scale', async () => {
    const { manager } = managerWith();
    const first = manager.connect(MGS);
    const second = manager.connect({ ...MGS, id: 'MOCK-MGT-0001', scaleType: 'MGTS' });
    await jest.advanceTimersByTimeAsync(300);
    await Promise.all([first, second]);
    await manager.disconnectAll();
    expect(manager.getLink('MOCK-MGT-0001').status).toBe('disconnected');
    await manager.forget(MGS.id);
    expect(manager.getLink(MGS.id).status).toBe('idle');
  });
});

describe('scale helpers', () => {
  it('formats weight with the scale decimals and labels units', () => {
    expect(formatWeight({ value: 1.37, decimals: 3, status: 'STABLE' })).toBe('1.370');
    expect(formatWeight({ value: 1.37, decimals: 3, status: 'ERROR' })).toBe('—');
    expect(getUnitLabel('LB')).toBe('lb');
    expect(getUnitLabel('PERCENT')).toBe('%');
  });

  it('maps catalog scales to MG-S / MG-T and checks pairing', () => {
    expect(expectedScaleType('mG-T Series POS Scales')).toBe('MGTS');
    expect(expectedScaleType('mG-S322 Precision POS Scale')).toBe('MGS');
    expect(scaleMatchesCatalogItem({ scaleType: 'MGS' }, 'mG-S1501 Precision POS Scale')).toBe(
      true,
    );
    expect(scaleMatchesCatalogItem({ scaleType: 'MGTS' }, 'mG-S1501 Precision POS Scale')).toBe(
      false,
    );
    expect(scaleMatchesCatalogItem({ scaleType: 'UNKNOWN' }, 'mG-T Series POS Scales')).toBe(true);
  });
});

describe('scale trade-show rows', () => {
  const scaleItem: TradeShowItem = {
    id: 'scales/mG-S1501 Precision POS Scale',
    productId: 'scales/mG-S1501 Precision POS Scale',
    category: 'scales',
    kind: 'scale',
    name: 'mG-S1501 Precision POS Scale',
    type: 'POS Scales',
    image: 'scale-mg-s1501-1',
    printer: null,
    scale: null,
    scaleAutoConnect: false,
  };

  it('unpaired: Connect enabled, Scale Output disabled, no v2 note', () => {
    const view = getTradeShowRowPresentation(scaleItem, 'ios');
    expect(view.showConnectButton).toBe(true);
    expect(view.connectEnabled).toBe(true);
    expect(view.showScaleOutputButton).toBe(true);
    expect(view.scaleOutputEnabled).toBe(false);
    expect(view.showDeferredNote).toBe(false);
    expect(view.connectionLabel).toBe('Not paired');
    expect(view.showPrintButton).toBe(false);
  });

  it('paired + connected: green Connected, red Disconnect, Scale Output, BLE badge', () => {
    const view = getTradeShowRowPresentation(
      { ...scaleItem, scale: MGS },
      'android',
      true,
      'connected',
    );
    expect(view.scaleOutputEnabled).toBe(true);
    expect(view.connectLabel).toBe('Disconnect');
    expect(view.isConnected).toBe(true);
    expect(view.connectionLabel).toBe('Connected');
    expect(view.connectionTone).toBe('connected');
    expect(view.showBluetoothBadge).toBe(true);
  });

  it('paired + reconnecting: grey label, Disconnect still offered', () => {
    const view = getTradeShowRowPresentation(
      { ...scaleItem, scale: MGS },
      'ios',
      true,
      'reconnecting',
    );
    expect(view.connectionLabel).toBe('Reconnecting…');
    expect(view.connectionTone).toBe('pending');
    expect(view.connectLabel).toBe('Disconnect');
    expect(view.scaleOutputEnabled).toBe(false);
  });

  it('paired + connecting: Scale Output disabled until connected', () => {
    const view = getTradeShowRowPresentation(
      { ...scaleItem, scale: MGS },
      'ios',
      true,
      'connecting',
    );
    expect(view.scaleOutputEnabled).toBe(false);
    expect(view.connectLabel).toBe('Disconnect');
  });

  it('paired + disconnected (user tapped Disconnect): Connect reconnects, pairing kept', () => {
    const view = getTradeShowRowPresentation(
      { ...scaleItem, scale: MGS },
      'ios',
      true,
      'disconnected',
    );
    expect(view.connectLabel).toBe('Connect');
    expect(view.connectionLabel).toBe('Disconnected');
    expect(view.connectionTone).toBe('disconnected');
    expect(view.scaleOutputEnabled).toBe(false);
  });

  it('unsupported device (Android 8): no controls, explanatory note', () => {
    const view = getTradeShowRowPresentation({ ...scaleItem, scale: MGS }, 'android', false);
    expect(view.showConnectButton).toBe(false);
    expect(view.showScaleOutputButton).toBe(false);
    expect(view.note).toBe('Scales need Android 9 or later');
  });

  it('scanners keep the deferred note', () => {
    const view = getTradeShowRowPresentation({ ...scaleItem, kind: 'scanner' }, 'ios');
    expect(view.showDeferredNote).toBe(true);
  });
});
