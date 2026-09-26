import { Platform } from 'react-native';
import DeviceInfo from 'react-native-device-info';
import { appConfig } from '../../config/appConfig';
import { scannerNativeModule } from '../../native/ScannerNativeModule';
import {
  ConnectionStatus,
  type PairingCodeType,
  type ScanResult,
  type ScannerBluetoothState,
  type ScannerDevice,
  type ScannerError,
  type ScannerPairingMode,
  type ScannerResult,
} from '../../types/scanner';
import type { IScannerAdapter } from './IScannerAdapter';
import { ScannerAndroidAdapter } from './ScannerAndroidAdapter';
import { ScannerIOSAdapter } from './ScannerIOSAdapter';
import { ScannerMockAdapter } from './ScannerMockAdapter';
import { ScannerAdapterError, toScannerError } from './scannerErrors';

/** Snapshot for `useSyncExternalStore` (a new object only when something changes). */
export interface ScannerState {
  status: ConnectionStatus;
  device: ScannerDevice | null;
  bluetoothState: ScannerBluetoothState;
  /** Last error (cleared by the next successful connect). */
  error: ScannerError | null;
}

type ScanListener = (scan: ScanResult) => void;

/**
 * The app's single entry point to barcode scanners. Wraps the platform adapter, converts failures to
 * `ScannerResult`, fans scan events out to listeners (ScannerProvider → focus registry), and keeps a
 * state snapshot for hooks. One active scanner at a time.
 */
export class ScannerServiceImpl {
  private state: ScannerState = {
    status: ConnectionStatus.DISCONNECTED,
    device: null,
    bluetoothState: 'unknown',
    error: null,
  };
  private readonly listeners = new Set<() => void>();
  private readonly scanListeners = new Set<ScanListener>();
  private readonly deviceFoundListeners = new Set<(device: ScannerDevice) => void>();
  private initialized: Promise<ScannerBluetoothState> | null = null;

  constructor(private readonly adapter: IScannerAdapter) {
    adapter.onBarcodeReceived(scan => this.scanListeners.forEach(listener => listener(scan)));
    adapter.onConnectionChange((status, device) =>
      this.setState({
        status,
        device,
        error: status === ConnectionStatus.CONNECTED ? null : this.state.error,
      }),
    );
    adapter.onError(error => this.setState({ error }));
    adapter.onDeviceFound(device => this.deviceFoundListeners.forEach(listener => listener(device)));
  }

  get platform(): IScannerAdapter['platform'] {
    return this.adapter.platform;
  }

  get pairingMode(): ScannerPairingMode {
    return this.adapter.pairingMode;
  }

  get isMock(): boolean {
    return this.adapter.platform === 'mock';
  }

  /**
   * Called once by ScannerProvider. On iOS this reads the Bluetooth state, which makes iOS show the
   * Bluetooth permission prompt the first time.
   */
  init(): Promise<ScannerBluetoothState> {
    if (!this.initialized) {
      this.initialized = (async () => {
        const bluetoothState =
          this.adapter.platform === 'android' ? 'notRequired' : await this.adapter.getBluetoothState();
        this.setState({ bluetoothState });
        return bluetoothState;
      })();
    }
    return this.initialized;
  }

  /** Re-reads the Bluetooth state (e.g. after returning from Settings). */
  async refreshBluetoothState(): Promise<ScannerBluetoothState> {
    const bluetoothState =
      this.adapter.platform === 'android' ? 'notRequired' : await this.adapter.getBluetoothState();
    this.setState({ bluetoothState });
    return bluetoothState;
  }

  getState = (): ScannerState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Every scan from the active scanner (and dev/mock scans). */
  onScan(listener: ScanListener): () => void {
    this.scanListeners.add(listener);
    return () => {
      this.scanListeners.delete(listener);
    };
  }

  onDeviceFound(listener: (device: ScannerDevice) => void): () => void {
    this.deviceFoundListeners.add(listener);
    return () => {
      this.deviceFoundListeners.delete(listener);
    };
  }

  /** iOS: pairing window (resolves with the scanner that paired). Android/mock: plugged-in scanners. */
  async discover(): Promise<ScannerResult<ScannerDevice[]>> {
    const previous = this.state.status;
    if (previous !== ConnectionStatus.CONNECTED) {
      this.setState({ status: ConnectionStatus.SCANNING, error: null });
    }
    const result = await this.run(() => this.adapter.startDiscovery());
    if (this.state.status === ConnectionStatus.SCANNING) {
      this.setState({ status: this.adapter.getConnectionStatus() });
    }
    if (!result.ok) {
      this.setState({ error: result.error });
    }
    return result;
  }

  stopDiscovery(): void {
    this.adapter.stopDiscovery();
    if (this.state.status === ConnectionStatus.SCANNING) {
      this.setState({ status: this.adapter.getConnectionStatus() });
    }
  }

  /** Connects `device`, replacing any other active scanner. */
  async connect(device: ScannerDevice): Promise<ScannerResult<void>> {
    const active = this.adapter.getActiveDevice();
    if (active && active.id !== device.id) {
      await this.disconnect();
    }
    if (active?.id === device.id && this.adapter.getConnectionStatus() === ConnectionStatus.CONNECTED) {
      return { ok: true, value: undefined };
    }
    const result = await this.run(() => this.adapter.connect(device));
    if (!result.ok) {
      this.setState({ error: result.error });
    }
    return result;
  }

  async disconnect(): Promise<ScannerResult<void>> {
    return this.run(() => this.adapter.disconnect());
  }

  /** iOS: scanners already paired with this iPad (Connect can skip the pairing codes). Others: []. */
  getPairedScanners(): Promise<ScannerDevice[]> {
    return this.adapter.getPairedScanners();
  }

  getPairingImage(type: PairingCodeType): Promise<ScannerResult<string>> {
    return this.run(() => this.adapter.getPairingImage(type));
  }

  getSdkVersion(): Promise<string> {
    return this.adapter.getSdkVersion();
  }

  /** App went to the background: stop any pairing/discovery scan (connections are left to the SDKs). */
  pause(): void {
    this.stopDiscovery();
  }

  /** App returned to the foreground: refresh Bluetooth state (the iOS SDK reconnects by itself). */
  resume(): void {
    this.refreshBluetoothState().catch(() => undefined);
  }

  /**
   * Dev helper: fire a scan without hardware. Uses the mock adapter when active, otherwise injects
   * the scan straight into the listeners.
   */
  simulateScan(data: string, symbology = 'UNKNOWN'): void {
    if (this.adapter instanceof ScannerMockAdapter) {
      this.adapter.triggerScan(data, symbology);
      return;
    }
    this.emitExternalScan(data, symbology);
  }

  /**
   * Delivers a scan that arrived another way — a USB scanner plugged into a station printer
   * (StarXpand input device) — to the same listeners as StarSCAN scans (Scanner Output, fields).
   */
  emitExternalScan(data: string, symbology = 'UNKNOWN'): void {
    const scan: ScanResult = { data, symbology, timestamp: Date.now() };
    this.scanListeners.forEach(listener => listener(scan));
  }

  /** The mock adapter, when in use (tests / dev tools). */
  get mockAdapter(): ScannerMockAdapter | null {
    return this.adapter instanceof ScannerMockAdapter ? this.adapter : null;
  }

  private async run<T>(task: () => Promise<T>): Promise<ScannerResult<T>> {
    try {
      return { ok: true, value: await task() };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof ScannerAdapterError ? error.error : toScannerError(error),
      };
    }
  }

  private setState(patch: Partial<ScannerState>): void {
    const next = { ...this.state, ...patch };
    if (
      next.status === this.state.status &&
      next.device?.id === this.state.device?.id &&
      next.bluetoothState === this.state.bluetoothState &&
      next.error === this.state.error
    ) {
      return;
    }
    this.state = next;
    this.listeners.forEach(listener => listener());
  }
}

function isSimulatorOrEmulator(): boolean {
  try {
    return DeviceInfo.isEmulatorSync?.() ?? false;
  } catch {
    return false;
  }
}

function createAdapter(): IScannerAdapter {
  // The StarSCAN iOS framework is device-only, and emulators have no USB/BLE scanner: use the mock.
  if (appConfig.scanner.useMock || scannerNativeModule.isMock || isSimulatorOrEmulator()) {
    return new ScannerMockAdapter();
  }
  return Platform.OS === 'ios'
    ? new ScannerIOSAdapter(scannerNativeModule)
    : new ScannerAndroidAdapter(scannerNativeModule);
}

/** App-wide scanner service. The rest of the app imports this — never an adapter directly. */
export const ScannerService = new ScannerServiceImpl(createAdapter());
