import type {
  BluetoothState,
  ScaleDescriptor,
  ScaleDisconnectReason,
  ScaleError,
  ScaleReading,
  ScaleResult,
} from '../../types/scale';

/** Callbacks a subscriber can register. Every event is already normalised. */
export interface ScaleEventHandlers {
  onReading?: (reading: ScaleReading) => void;
  onConnect?: (id: string) => void;
  onDisconnect?: (id: string, reason: ScaleDisconnectReason, error?: ScaleError) => void;
  onError?: (error: ScaleError) => void;
  onBluetoothStateChange?: (state: BluetoothState) => void;
}

export interface ScaleDiscoveryOptions {
  timeoutMs: number;
  /** Called once per newly found scale while discovery runs. */
  onFound?: (scale: ScaleDescriptor) => void;
}

/**
 * Platform adapter over the StarMgsIO native module. `ScaleService` picks the implementation by
 * `Platform.OS`; platform quirks (permissions, Bluetooth state, OS support, interfaces) live in the
 * adapters. Adapter methods never throw — they resolve to `ScaleResult`.
 */
export interface IScaleAdapter {
  readonly platform: 'ios' | 'android';
  /** Whether this OS version can use StarMgsIO at all (Android SDK: Android 9+). */
  isSupported: () => boolean;
  /** `true` when running against `ScaleMockModule` rather than the native SDK. */
  readonly isMock: boolean;
  discover: (options: ScaleDiscoveryOptions) => Promise<ScaleResult<ScaleDescriptor[]>>;
  stopDiscovery: () => Promise<void>;
  connect: (scale: ScaleDescriptor) => Promise<ScaleResult<void>>;
  disconnect: (id: string) => Promise<ScaleResult<void>>;
  /** Zero point adjustment (the scale's tare is done with its own TARE key; no SDK tare API). */
  zero: (id: string) => Promise<ScaleResult<void>>;
  getBluetoothState: () => Promise<BluetoothState>;
  getSdkVersion: () => Promise<string>;
  /** Subscribes to native events; returns an unsubscribe function. */
  subscribe: (handlers: ScaleEventHandlers) => () => void;
}
