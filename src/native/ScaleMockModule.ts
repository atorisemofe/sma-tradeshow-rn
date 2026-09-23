import type { BluetoothState, ScaleInterface, ScaleReading, ScaleType } from '../types/scale';
import type {
  NativeDiscoveredScale,
  ScaleEventName,
  ScaleEventPayloads,
  ScaleNativeModule,
  ScaleSubscription,
} from './ScaleNativeModule';

/**
 * In-memory stand-in for the StarMgsIO native modules. Used by Jest and whenever the native module
 * isn't linked (or `appConfig.scale.useMock` is on) so screens can be exercised on a simulator without
 * a real MG-S / MG-T scale. Emits the same events and payloads as the native modules.
 */

const MOCK_SCALES: readonly NativeDiscoveredScale[] = [
  { id: 'MOCK-MGS-0001', name: 'MG-S1501 (mock)', interface: 'bluetoothLE', scaleType: 'MGS' },
  { id: 'MOCK-MGT-0001', name: 'MG-T30 (mock)', interface: 'bluetoothLE', scaleType: 'MGTS' },
];

const DISCOVERY_STEP_MS = 400;
const CONNECT_DELAY_MS = 300;
const READING_INTERVAL_MS = 500;

/** Sample weights (kg) the mock cycles through, settling on each for a few readings. */
const WEIGHT_STEPS_KG = [0, 0.254, 0.254, 0.254, 1.37, 1.37, 1.37, 1.37, 0.5, 0.5, 0.5];

interface MockOptions {
  scales?: readonly NativeDiscoveredScale[];
  bluetoothState?: BluetoothState;
}

type Listener = (payload: unknown) => void;

function rejection(code: string, message: string, recoverable: boolean): Error {
  const error = new Error(message) as Error & { code: string; userInfo: Record<string, unknown> };
  error.code = code;
  error.userInfo = { recoverable };
  return error;
}

export function createScaleMockModule(options: MockOptions = {}): ScaleNativeModule {
  const scales = options.scales ?? MOCK_SCALES;
  const bluetoothState: BluetoothState = options.bluetoothState ?? 'poweredOn';
  const listeners = new Map<ScaleEventName, Set<Listener>>();
  const connected = new Map<
    string,
    { timer: ReturnType<typeof setInterval>; step: number; zero: number }
  >();
  let discovery: { timers: ReturnType<typeof setTimeout>[]; finish: () => void } | null = null;

  function emit<E extends ScaleEventName>(event: E, payload: ScaleEventPayloads[E]): void {
    listeners.get(event)?.forEach(listener => listener(payload));
  }

  function find(id: string): NativeDiscoveredScale | undefined {
    return scales.find(scale => scale.id === id);
  }

  function reading(id: string, scaleType: ScaleType, kg: number, stable: boolean): ScaleReading {
    const decimals = scaleType === 'MGTS' ? 3 : 2;
    return {
      id,
      value: Number(kg.toFixed(decimals)),
      decimals,
      unit: 'KG',
      status: stable ? 'STABLE' : 'UNSTABLE',
      isStable: stable,
      dataType: 'NET_NOT_TARED',
      comparator: scaleType === 'MGS' ? 'OK' : null,
      raw: `ST,GS,${kg.toFixed(decimals)}kg`,
      timestamp: Date.now(),
    };
  }

  function stopReadings(id: string): void {
    const entry = connected.get(id);
    if (entry) {
      clearInterval(entry.timer);
      connected.delete(id);
    }
  }

  return {
    isMock: true,

    startDiscovery: timeoutMs =>
      new Promise(resolve => {
        if (bluetoothState !== 'poweredOn') {
          throw rejection('BLUETOOTH_OFF', 'Bluetooth is not powered on (mock)', true);
        }
        discovery?.finish();
        const found: NativeDiscoveredScale[] = [];
        const finish = (): void => {
          current.timers.forEach(clearTimeout);
          if (discovery === current) {
            discovery = null;
          }
          resolve(found);
        };
        const current = { timers: [] as ReturnType<typeof setTimeout>[], finish };
        discovery = current;
        scales.forEach((scale, index) => {
          current.timers.push(
            setTimeout(() => {
              found.push(scale);
              emit('StarMgsIO.onDiscoverScale', scale);
            }, DISCOVERY_STEP_MS * (index + 1)),
          );
        });
        current.timers.push(setTimeout(finish, timeoutMs));
      }),

    stopDiscovery: async () => {
      discovery?.finish();
    },

    connect: (id: string, _interfaceType: ScaleInterface) =>
      new Promise((resolve, reject) => {
        const scale = find(id);
        if (!scale) {
          reject(rejection('UNKNOWN_SCALE', `No mock scale ${id}`, false));
          return;
        }
        if (connected.has(id)) {
          reject(rejection('ALREADY_CONNECTED', 'Already connected (mock)', true));
          return;
        }
        setTimeout(() => {
          const entry = {
            step: 0,
            zero: 0,
            timer: setInterval(() => {
              const weight = WEIGHT_STEPS_KG[entry.step % WEIGHT_STEPS_KG.length] ?? 0;
              const previous =
                WEIGHT_STEPS_KG[(entry.step - 1 + WEIGHT_STEPS_KG.length) % WEIGHT_STEPS_KG.length];
              entry.step += 1;
              emit(
                'StarMgsIO.onReadScaleData',
                reading(id, scale.scaleType, Math.max(0, weight - entry.zero), previous === weight),
              );
            }, READING_INTERVAL_MS),
          };
          connected.set(id, entry);
          emit('StarMgsIO.onConnectScale', { id });
          resolve();
        }, CONNECT_DELAY_MS);
      }),

    disconnect: async id => {
      if (connected.has(id)) {
        stopReadings(id);
        emit('StarMgsIO.onDisconnectScale', { id, reason: 'requested' });
      }
    },

    zero: async id => {
      const entry = connected.get(id);
      if (!entry) {
        throw rejection('NOT_CONNECTED', 'Not connected (mock)', false);
      }
      entry.zero =
        WEIGHT_STEPS_KG[(entry.step - 1 + WEIGHT_STEPS_KG.length) % WEIGHT_STEPS_KG.length] ?? 0;
      emit('StarMgsIO.onUpdateSetting', { id, setting: 'ZERO_POINT_ADJUSTMENT' });
    },

    getBluetoothState: async () => bluetoothState,

    getSdkVersion: async () => 'mock',

    addListener: (event, listener): ScaleSubscription => {
      const set = listeners.get(event) ?? new Set<Listener>();
      set.add(listener as Listener);
      listeners.set(event, set);
      return { remove: () => set.delete(listener as Listener) };
    },
  };
}
