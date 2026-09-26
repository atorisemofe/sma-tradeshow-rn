import type {
  ConnectionStatus,
  PairingCodeType,
  ScanResult,
  ScannerBluetoothState,
  ScannerDevice,
} from '../types/scanner';
import type {
  ScannerEventName,
  ScannerEventPayloads,
  ScannerNativeModule,
  ScannerSubscription,
} from './ScannerNativeModule';

/**
 * In-memory stand-in for the StarSCAN native modules (Jest, iOS simulator — the StarSCAN framework is
 * device-only — and Android emulators). Emits the same events as the native modules, plus test hooks
 * to fire scans and simulate connection changes.
 */

export const MOCK_SCANNERS: readonly ScannerDevice[] = [
  { id: 'MOCK-SCANNER-BLE', name: 'BSH-32B (mock)', connectionType: 'BLE' },
  { id: 'usb:1305:mock', name: 'BSH-20U (mock)', connectionType: 'USB' },
];

const DISCOVERY_DELAY_MS = 300;
const CONNECT_DELAY_MS = 200;

type Listener = (payload: unknown) => void;

export interface ScannerMockModule extends ScannerNativeModule {
  /** Fires a scan as if the active scanner read a barcode (works even when "disconnected"). */
  triggerScan: (data: string, symbology?: string) => void;
  /** Simulates the active scanner dropping (CONNECTING) and coming back (CONNECTED). */
  simulateConnectionLoss: () => void;
  simulateReconnect: () => void;
  /** Simulates USB permission being denied on the next connect. */
  denyNextConnect: () => void;
}

function rejection(code: string, message: string, recoverable: boolean): Error {
  const error = new Error(message) as Error & { code: string; userInfo: Record<string, unknown> };
  error.code = code;
  error.userInfo = { code, message, recoverable };
  return error;
}

export function createScannerMockModule(
  options: { devices?: readonly ScannerDevice[] } = {},
): ScannerMockModule {
  const devices = options.devices ?? MOCK_SCANNERS;
  const listeners = new Map<ScannerEventName, Set<Listener>>();
  let active: ScannerDevice | null = null;
  let denyNext = false;

  function emit<E extends ScannerEventName>(event: E, payload: ScannerEventPayloads[E]): void {
    listeners.get(event)?.forEach(listener => listener(payload));
  }

  function status(value: ConnectionStatus, device?: ScannerDevice): void {
    emit('ScannerConnectionChange', device ? { status: value, device } : { status: value });
  }

  return {
    isMock: true,

    startDiscovery: timeoutMs =>
      new Promise(resolve => {
        status('SCANNING');
        setTimeout(() => {
          devices.forEach(device => emit('ScannerDeviceFound', device));
          resolve([...devices]);
        }, Math.min(DISCOVERY_DELAY_MS, timeoutMs));
      }),

    stopDiscovery: async () => undefined,

    connect: deviceId =>
      new Promise((resolve, reject) => {
        const device = devices.find(candidate => candidate.id === deviceId);
        if (!device) {
          reject(rejection('USB_DEVICE_NOT_FOUND', `No mock scanner ${deviceId}`, true));
          return;
        }
        if (denyNext) {
          denyNext = false;
          reject(rejection('USB_PERMISSION_DENIED', 'USB permission denied (mock)', true));
          return;
        }
        status('CONNECTING', device);
        setTimeout(() => {
          active = device;
          status('CONNECTED', device);
          resolve();
        }, CONNECT_DELAY_MS);
      }),

    disconnect: async () => {
      active = null;
      status('DISCONNECTED');
    },

    getPairedScanners: async (): Promise<ScannerDevice[]> => [],

    getPairingImage: async (_type: PairingCodeType) => {
      throw rejection('NOT_AVAILABLE', 'The mock scanner pairs from a list', false);
    },

    getBluetoothState: async (): Promise<ScannerBluetoothState> => 'poweredOn',

    getSdkVersion: async () => 'mock',

    addListener: (event, listener): ScannerSubscription => {
      const set = listeners.get(event) ?? new Set<Listener>();
      set.add(listener as Listener);
      listeners.set(event, set);
      return { remove: () => set.delete(listener as Listener) };
    },

    triggerScan: (data, symbology = 'UNKNOWN') => {
      const scan: ScanResult = { data, symbology, timestamp: Date.now() };
      emit('ScannerBarcodeReceived', scan);
    },

    simulateConnectionLoss: () => {
      if (active) {
        status('CONNECTING', active);
      }
    },

    simulateReconnect: () => {
      if (active) {
        status('CONNECTED', active);
      }
    },

    denyNextConnect: () => {
      denyNext = true;
    },
  };
}
