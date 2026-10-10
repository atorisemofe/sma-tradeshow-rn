/**
 * Scanner layer tests (Phase 3C): focus registry routing/buffering, ScannerService over the mock
 * adapter, error normalisation, row presentation per platform, catalog code lookup, store pairing.
 * Real BSH-32B (iOS BLE) and BSH-20U / BSD-40U (Android USB) behaviour is verified on hardware.
 */
import { searchProducts } from '../src/data/catalog';
import { ScannerFocusRegistry } from '../src/hooks/useScannerFocusRegistry';
import { createScannerMockModule, MOCK_SCANNERS } from '../src/native/ScannerMockModule';
import { ScannerMockAdapter } from '../src/services/scanners/ScannerMockAdapter';
import { ScannerServiceImpl } from '../src/services/scanners/ScannerService';
import { toScannerError } from '../src/services/scanners/scannerErrors';
import { useTradeShowStore } from '../src/store/tradeShowStore';
import { getProductById } from '../src/data/catalog';
import type { ScanResult } from '../src/types/scanner';
import type { TradeShowItem } from '../src/types/tradeShow';
import { getTradeShowRowPresentation } from '../src/utils/tradeShowRow';

jest.mock('react-native-device-info', () => ({
  __esModule: true,
  default: { isEmulatorSync: () => false },
}));

const scan = (data: string): ScanResult => ({ data, symbology: 'UNKNOWN', timestamp: 1 });

describe('ScannerFocusRegistry', () => {
  it('delivers a scan only to the focused field', () => {
    const registry = new ScannerFocusRegistry(30_000);
    const a = jest.fn();
    const b = jest.fn();
    registry.register('a', { onScan: a, bufferScans: true });
    registry.register('b', { onScan: b, bufferScans: true });
    registry.focus('b');
    registry.dispatch(scan('123'));
    expect(b).toHaveBeenCalledWith(scan('123'));
    expect(a).not.toHaveBeenCalled();
  });

  it('buffers the last scan while nothing is focused and applies it on next focus', () => {
    const registry = new ScannerFocusRegistry(30_000);
    const a = jest.fn();
    registry.register('a', { onScan: a, bufferScans: true });
    registry.dispatch(scan('first'));
    registry.dispatch(scan('second'));
    expect(a).not.toHaveBeenCalled();
    registry.focus('a');
    expect(a).toHaveBeenCalledTimes(1);
    expect(a).toHaveBeenCalledWith(scan('second'));
    // Consumed: focusing again doesn't repeat it.
    registry.blur('a');
    registry.focus('a');
    expect(a).toHaveBeenCalledTimes(1);
  });

  it('respects bufferScans=false and the buffer TTL', () => {
    let now = 0;
    const registry = new ScannerFocusRegistry(1_000, () => now);
    const noBuffer = jest.fn();
    const buffered = jest.fn();
    registry.register('noBuffer', { onScan: noBuffer, bufferScans: false });
    registry.register('buffered', { onScan: buffered, bufferScans: true });
    registry.dispatch(scan('kept'));
    registry.focus('noBuffer');
    expect(noBuffer).not.toHaveBeenCalled();
    registry.focus('buffered'); // still fresh, handed on
    expect(buffered).toHaveBeenCalledWith(scan('kept'));

    registry.blur('buffered');
    registry.dispatch(scan('stale'));
    now = 5_000;
    registry.focus('buffered');
    expect(buffered).toHaveBeenCalledTimes(1);
  });

  it('unregister cleans up (and only removes its own registration)', () => {
    const registry = new ScannerFocusRegistry(30_000);
    const first = jest.fn();
    const second = jest.fn();
    const unregisterFirst = registry.register('field', { onScan: first, bufferScans: true });
    registry.register('field', { onScan: second, bufferScans: true }); // re-mount replaced it
    unregisterFirst();
    expect(registry.size).toBe(1);
    registry.focus('field');
    registry.dispatch(scan('x'));
    expect(second).toHaveBeenCalled();
    expect(first).not.toHaveBeenCalled();
  });

  it('notifies focus subscribers', () => {
    const registry = new ScannerFocusRegistry(30_000);
    const listener = jest.fn();
    registry.subscribe(listener);
    registry.register('a', { onScan: jest.fn(), bufferScans: true });
    registry.focus('a');
    expect(registry.getFocusedField()).toBe('a');
    registry.blur('a');
    expect(registry.getFocusedField()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(2);
  });
});

describe('ScannerService (mock adapter)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  function service() {
    const adapter = new ScannerMockAdapter(createScannerMockModule());
    return { adapter, service: new ScannerServiceImpl(adapter) };
  }

  it('discovers, connects, fans scans out and disconnects', async () => {
    const { adapter, service: scanner } = service();
    const found = jest.fn();
    scanner.onDeviceFound(found);
    const discovering = scanner.discover();
    expect(scanner.getState().status).toBe('SCANNING');
    await jest.advanceTimersByTimeAsync(300);
    const result = await discovering;
    expect(result.ok && result.value.map(device => device.id)).toEqual(
      MOCK_SCANNERS.map(device => device.id),
    );
    expect(found).toHaveBeenCalledTimes(MOCK_SCANNERS.length);

    const device = MOCK_SCANNERS[1];
    if (!device) {
      throw new Error('fixture');
    }
    const connecting = scanner.connect(device);
    await jest.advanceTimersByTimeAsync(200);
    expect((await connecting).ok).toBe(true);
    expect(scanner.getState()).toMatchObject({ status: 'CONNECTED', device, error: null });

    const received: ScanResult[] = [];
    const first = scanner.onScan(scanResult => received.push(scanResult));
    const second = jest.fn();
    scanner.onScan(second);
    adapter.triggerScan('4006381333931');
    expect(received[0]).toMatchObject({ data: '4006381333931', symbology: 'UNKNOWN' });
    expect(second).toHaveBeenCalledTimes(1);
    first();

    adapter.simulateConnectionLoss();
    expect(scanner.getState().status).toBe('CONNECTING');
    adapter.simulateReconnect();
    expect(scanner.getState().status).toBe('CONNECTED');

    expect((await scanner.disconnect()).ok).toBe(true);
    expect(scanner.getState()).toMatchObject({ status: 'DISCONNECTED', device: null });
  });

  it('USB permission denied is a recoverable error in state and result', async () => {
    const { adapter, service: scanner } = service();
    adapter.denyNextConnect();
    const device = MOCK_SCANNERS[1];
    if (!device) {
      throw new Error('fixture');
    }
    const result = await scanner.connect(device);
    expect(!result.ok && result.error).toMatchObject({
      code: 'USB_PERMISSION_DENIED',
      recoverable: true,
    });
    expect(scanner.getState().status).toBe('ERROR');
    expect(scanner.getState().error?.code).toBe('USB_PERMISSION_DENIED');
  });

  it('connecting another scanner replaces the active one', async () => {
    const { service: scanner } = service();
    const [ble, usb] = MOCK_SCANNERS;
    if (!ble || !usb) {
      throw new Error('fixture');
    }
    const first = scanner.connect(ble);
    await jest.advanceTimersByTimeAsync(200);
    await first;
    const second = scanner.connect(usb);
    await jest.advanceTimersByTimeAsync(200);
    await second;
    expect(scanner.getState().device?.id).toBe(usb.id);
  });

  it('simulateScan works without hardware; mock pairs from a list', () => {
    const { service: scanner } = service();
    const listener = jest.fn();
    scanner.onScan(listener);
    scanner.simulateScan('DEV-1');
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ data: 'DEV-1' }));
    expect(scanner.pairingMode).toBe('list');
    expect(scanner.isMock).toBe(true);
  });
});

describe('scanner errors', () => {
  it('normalises native rejections', () => {
    expect(
      toScannerError({ code: 'USB_PERMISSION_DENIED', message: 'denied', userInfo: {} }),
    ).toEqual({ code: 'USB_PERMISSION_DENIED', message: 'denied', recoverable: true });
    expect(toScannerError({ code: 'EUNSPECIFIED', userInfo: { code: 'BLUETOOTH_OFF' } }).code).toBe(
      'BLUETOOTH_OFF',
    );
    expect(toScannerError(new Error('boom'))).toMatchObject({
      code: 'UNEXPECTED',
      recoverable: false,
    });
  });
});

describe('scanner trade-show rows', () => {
  const base: TradeShowItem = {
    id: 'scanners/BSH-32B Wireless 1D/2D Bluetooth Barcode Scanner',
    productId: 'scanners/BSH-32B Wireless 1D/2D Bluetooth Barcode Scanner',
    category: 'scanners',
    kind: 'scanner',
    name: 'BSH-32B Wireless 1D/2D Bluetooth Barcode Scanner',
    type: 'Scanners',
    image: 'scanner-bsh-32b-bl-1',
    printer: null,
    scale: null,
    scaleAutoConnect: false,
    scanner: null,
    scannerAutoConnect: false,
    drawerAutoConnect: false,
  };
  const ble = { id: 'UUID-1', name: 'BSH-32B', connectionType: 'BLE' as const };

  it('BSH-32B on iOS: Connect, Scanner Output disabled until connected', () => {
    const unpaired = getTradeShowRowPresentation(base, 'ios');
    expect(unpaired).toMatchObject({
      showConnectButton: true,
      connectLabel: 'Connect',
      connectionLabel: 'Not paired',
      showScannerOutputButton: true,
      scannerOutputEnabled: false,
      note: null,
    });
    const connecting = getTradeShowRowPresentation(
      { ...base, scanner: ble },
      'ios',
      true,
      'idle',
      'CONNECTING',
    );
    expect(connecting).toMatchObject({
      connectLabel: 'Disconnect',
      scannerOutputEnabled: false,
      connectionTone: 'pending',
    });
    const connected = getTradeShowRowPresentation(
      { ...base, scanner: ble },
      'ios',
      true,
      'idle',
      'CONNECTED',
    );
    expect(connected).toMatchObject({
      connectionLabel: 'Connected',
      scannerOutputEnabled: true,
      showBluetoothBadge: true,
    });
    const disconnected = getTradeShowRowPresentation(
      { ...base, scanner: ble },
      'ios',
      true,
      'idle',
      'DISCONNECTED',
    );
    expect(disconnected).toMatchObject({ connectLabel: 'Connect', scannerOutputEnabled: false });
  });

  it('every scanner connects on Android over USB; on iPad only the BLE models (BSH-20B, BSH-32B)', () => {
    for (const name of [
      'BSH-32B Wireless 1D/2D Bluetooth Barcode Scanner',
      'BSH-20B Wireless 1D/2D Bluetooth Barcode Scanner',
      'BSH-32U Handheld 1D/2D USB Barcode Scanner',
      'BSH-20U Handheld Wired USB 1D/2D Barcode Scanner',
      'BSD-40U Desktop 1D/2D Barcode Scanner',
    ]) {
      expect(getTradeShowRowPresentation({ ...base, name }, 'android')).toMatchObject({
        showConnectButton: true,
        note: null,
      });
    }
    expect(getTradeShowRowPresentation(base, 'ios').showConnectButton).toBe(true);
    const bsh20b = { ...base, name: 'BSH-20B Wireless 1D/2D Bluetooth Barcode Scanner' };
    expect(getTradeShowRowPresentation(bsh20b, 'ios')).toMatchObject({
      showConnectButton: true,
      showScannerOutputButton: true,
      note: null,
    });
    const product = getProductById('scanners/BSH-20B Wireless 1D/2D Bluetooth Barcode Scanner');
    expect(product).toMatchObject({ kind: 'scanner', image: 'scanner-bsh-20b-bl-1' });
    expect(product?.model.modelNumber).toEqual(['37950940', '37950950']);
    const usb = { ...base, name: 'BSH-32U Handheld 1D/2D USB Barcode Scanner' };
    expect(getTradeShowRowPresentation(usb, 'ios')).toMatchObject({
      showConnectButton: false,
      note: 'Connects to Android tablets over USB',
    });
  });
});

describe('catalog search', () => {
  it('searches names and part numbers', () => {
    expect(searchProducts('cd5').some(product => product.item.includes('CD5'))).toBe(true);
    expect(searchProducts('')).toEqual([]);
  });
});

describe('store: scanner pairing', () => {
  it('pairs, keeps a single auto-connect scanner, and forgets', () => {
    const bsh32 = getProductById('scanners/BSH-32B Wireless 1D/2D Bluetooth Barcode Scanner');
    const bsh20 = getProductById('scanners/BSH-20U Handheld Wired USB 1D/2D Barcode Scanner');
    if (!bsh32 || !bsh20) {
      throw new Error('fixture');
    }
    const store = useTradeShowStore.getState();
    store.addProduct(bsh32);
    store.addProduct(bsh20);
    useTradeShowStore
      .getState()
      .assignScanner(bsh32.id, { id: 'A', name: 'A', connectionType: 'BLE' });
    useTradeShowStore
      .getState()
      .assignScanner(bsh20.id, { id: 'B', name: 'B', connectionType: 'USB' });
    const items = useTradeShowStore.getState().items;
    expect(items.find(item => item.id === bsh32.id)).toMatchObject({ scannerAutoConnect: false });
    expect(items.find(item => item.id === bsh20.id)).toMatchObject({ scannerAutoConnect: true });
    useTradeShowStore.getState().setScannerAutoConnect(bsh20.id, false);
    expect(useTradeShowStore.getState().items.find(item => item.id === bsh20.id)?.scanner?.id).toBe(
      'B',
    );
    useTradeShowStore.getState().forgetScanner(bsh20.id);
    expect(
      useTradeShowStore.getState().items.find(item => item.id === bsh20.id)?.scanner,
    ).toBeNull();
  });
});
