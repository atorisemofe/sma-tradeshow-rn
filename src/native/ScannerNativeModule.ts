import { NativeEventEmitter, NativeModules } from 'react-native';
import type {
  ConnectionStatus,
  PairingCodeType,
  ScanResult,
  ScannerBluetoothState,
  ScannerDevice,
} from '../types/scanner';
import { createScannerMockModule } from './ScannerMockModule';

/**
 * TypeScript side of the StarSCAN native modules (`ios/ScannerModule/ScannerModule.swift`,
 * `android/.../scanner/ScannerModule.java`). Both register as `StarScannerModule` and emit the same
 * four events with the same payloads.
 *
 * Only `src/services/scanners` may import this file (ESLint `no-restricted-imports`).
 */

export const SCANNER_EVENTS = {
  barcodeReceived: 'ScannerBarcodeReceived',
  connectionChange: 'ScannerConnectionChange',
  error: 'ScannerError',
  deviceFound: 'ScannerDeviceFound',
} as const;

export interface ScannerEventPayloads {
  [SCANNER_EVENTS.barcodeReceived]: ScanResult;
  /** `device` is the scanner the status refers to (absent for DISCONNECTED / SCANNING). */
  [SCANNER_EVENTS.connectionChange]: { status: ConnectionStatus; device?: ScannerDevice };
  [SCANNER_EVENTS.error]: { code: string; message: string; recoverable: boolean };
  [SCANNER_EVENTS.deviceFound]: ScannerDevice;
}

export type ScannerEventName = keyof ScannerEventPayloads;

export interface ScannerSubscription {
  remove: () => void;
}

/** Methods exported by both native modules. Promises reject with `{ code, message, userInfo }`. */
export interface ScannerNativeMethods {
  /**
   * iOS: enter pairing mode (the SDK connects when the scanner reads the pairing barcode) and resolve
   * with the scanner that connected; rejects PAIRING_TIMEOUT after `timeoutMs`, resolves [] when
   * `stopDiscovery` cancels it. Android: resolve with plugged-in scanners.
   */
  startDiscovery: (timeoutMs: number) => Promise<ScannerDevice[]>;
  stopDiscovery: () => Promise<void>;
  /** Connect (or adopt) a scanner and make it the active one. */
  connect: (deviceId: string) => Promise<void>;
  /** Disconnect the active scanner and stop reconnecting to it. */
  disconnect: () => Promise<void>;
  /** iOS: scanners already paired and connected to this device (no pairing code needed). Android: []. */
  getPairedScanners: () => Promise<ScannerDevice[]>;
  /** iOS only: base64 PNG of the SDK's pairing barcode. Android rejects NOT_AVAILABLE. */
  getPairingImage: (type: PairingCodeType) => Promise<string>;
  getBluetoothState: () => Promise<ScannerBluetoothState>;
  getSdkVersion: () => Promise<string>;
}

export interface ScannerNativeModule extends ScannerNativeMethods {
  /** `true` when running against the mock (Jest, simulator/emulator). */
  readonly isMock: boolean;
  addListener: <E extends ScannerEventName>(
    event: E,
    listener: (payload: ScannerEventPayloads[E]) => void,
  ) => ScannerSubscription;
}

type RawNativeModule = ScannerNativeMethods & {
  addListener: (eventName: string) => void;
  removeListeners: (count: number) => void;
};

function wrapNativeModule(native: RawNativeModule): ScannerNativeModule {
  const emitter = new NativeEventEmitter(native);
  return {
    isMock: false,
    startDiscovery: timeoutMs => native.startDiscovery(timeoutMs),
    stopDiscovery: () => native.stopDiscovery(),
    connect: deviceId => native.connect(deviceId),
    disconnect: () => native.disconnect(),
    getPairedScanners: () => native.getPairedScanners(),
    getPairingImage: type => native.getPairingImage(type),
    getBluetoothState: () => native.getBluetoothState(),
    getSdkVersion: () => native.getSdkVersion(),
    addListener: (event, listener) =>
      emitter.addListener(event, payload =>
        listener(payload as ScannerEventPayloads[typeof event]),
      ),
  };
}

const nativeModule = NativeModules.StarScannerModule as RawNativeModule | undefined;

/** Real native module when linked, otherwise the mock. */
export const scannerNativeModule: ScannerNativeModule = nativeModule
  ? wrapNativeModule(nativeModule)
  : createScannerMockModule();
