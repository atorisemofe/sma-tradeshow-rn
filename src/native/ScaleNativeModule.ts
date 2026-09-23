import { NativeEventEmitter, NativeModules } from 'react-native';
import type {
  BluetoothState,
  ScaleDisconnectReason,
  ScaleError,
  ScaleInterface,
  ScaleReading,
  ScaleType,
} from '../types/scale';
import { createScaleMockModule } from './ScaleMockModule';

/**
 * TypeScript side of the StarMgsIO native modules (`ios/ScaleModule/ScaleModule.swift`,
 * `android/.../scale/ScaleModule.java`). Both register as `StarMgsIOModule` and emit the same events
 * with the same payloads. Event names follow the SDK callbacks (`onDiscoverScale`, `onReadScaleData`, …)
 * so Star's release notes map directly to this contract.
 *
 * Only `src/services/scales` may import this file (ESLint `no-restricted-imports`).
 */

export const SCALE_EVENTS = {
  discoverScale: 'StarMgsIO.onDiscoverScale',
  connectScale: 'StarMgsIO.onConnectScale',
  disconnectScale: 'StarMgsIO.onDisconnectScale',
  readScaleData: 'StarMgsIO.onReadScaleData',
  updateSetting: 'StarMgsIO.onUpdateSetting',
  bluetoothStateChange: 'StarMgsIO.onBluetoothStateChange',
  error: 'StarMgsIO.onError',
} as const;

/** A scale as reported by discovery. */
export interface NativeDiscoveredScale {
  id: string;
  name: string;
  interface: ScaleInterface;
  scaleType: ScaleType;
}

/** Payload of every event, keyed by event name. */
export interface ScaleEventPayloads {
  [SCALE_EVENTS.discoverScale]: NativeDiscoveredScale;
  [SCALE_EVENTS.connectScale]: { id: string };
  [SCALE_EVENTS.disconnectScale]: {
    id: string;
    reason: ScaleDisconnectReason;
    error?: NativeScaleError;
  };
  [SCALE_EVENTS.readScaleData]: ScaleReading;
  [SCALE_EVENTS.updateSetting]: {
    id: string;
    setting: 'ZERO_POINT_ADJUSTMENT';
    error?: NativeScaleError;
  };
  [SCALE_EVENTS.bluetoothStateChange]: { state: BluetoothState };
  [SCALE_EVENTS.error]: NativeScaleError;
}

export type ScaleEventName = keyof ScaleEventPayloads;

/** Error as produced by native code (codes are validated/normalised in `scaleErrors.ts`). */
export type NativeScaleError = Omit<ScaleError, 'code'> & { code: string };

export interface ScaleSubscription {
  remove: () => void;
}

/** Methods exported by both native modules. Promises reject with `{ code, message, userInfo }`. */
export interface ScaleNativeMethods {
  /** Scans for `timeoutMs`, emitting `onDiscoverScale` per scale; resolves with every scale found. */
  startDiscovery: (timeoutMs: number) => Promise<NativeDiscoveredScale[]>;
  stopDiscovery: () => Promise<void>;
  connect: (id: string, interfaceType: ScaleInterface) => Promise<void>;
  disconnect: (id: string) => Promise<void>;
  /** `ScaleSetting.ZeroPointAdjustment` — the only setting both SDKs expose (no tare API). */
  zero: (id: string) => Promise<void>;
  getBluetoothState: () => Promise<BluetoothState>;
  getSdkVersion: () => Promise<string>;
}

export interface ScaleNativeModule extends ScaleNativeMethods {
  /** `true` when running against the mock (simulator without the native module, Jest). */
  readonly isMock: boolean;
  addListener: <E extends ScaleEventName>(
    event: E,
    listener: (payload: ScaleEventPayloads[E]) => void,
  ) => ScaleSubscription;
}

/** `addListener`/`removeListeners` are required by `NativeEventEmitter` (no-ops natively on Android). */
type RawNativeModule = ScaleNativeMethods & {
  addListener: (eventName: string) => void;
  removeListeners: (count: number) => void;
};

function wrapNativeModule(native: RawNativeModule): ScaleNativeModule {
  const emitter = new NativeEventEmitter(native);
  return {
    isMock: false,
    startDiscovery: timeoutMs => native.startDiscovery(timeoutMs),
    stopDiscovery: () => native.stopDiscovery(),
    connect: (id, interfaceType) => native.connect(id, interfaceType),
    disconnect: id => native.disconnect(id),
    zero: id => native.zero(id),
    getBluetoothState: () => native.getBluetoothState(),
    getSdkVersion: () => native.getSdkVersion(),
    addListener: (event, listener) =>
      emitter.addListener(event, payload => listener(payload as ScaleEventPayloads[typeof event])),
  };
}

const nativeModule = NativeModules.StarMgsIOModule as RawNativeModule | undefined;

/**
 * The scale bridge. Uses the real native module when it is linked, otherwise the mock
 * (e.g. Jest, or a build without the scale pod), so the rest of the app never branches on it.
 */
export const scaleNativeModule: ScaleNativeModule = nativeModule
  ? wrapNativeModule(nativeModule)
  : createScaleMockModule();
