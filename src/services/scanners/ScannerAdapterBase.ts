import {
  SCANNER_EVENTS,
  type ScannerNativeModule,
  type ScannerSubscription,
} from '../../native/ScannerNativeModule';
import {
  ConnectionStatus,
  type PairingCodeType,
  type ScanResult,
  type ScannerBluetoothState,
  type ScannerDevice,
  type ScannerError,
  type ScannerPairingMode,
} from '../../types/scanner';
import type { IScannerAdapter } from './IScannerAdapter';
import { ScannerAdapterError, toScannerError } from './scannerErrors';

const STATUSES = new Set<string>(Object.values(ConnectionStatus));

/**
 * Shared adapter logic over a `ScannerNativeModule`: event wiring, status tracking and error
 * normalisation. Subclasses add platform rules in `beforeDiscovery` and set timeouts / pairing mode.
 */
export abstract class ScannerAdapterBase implements IScannerAdapter {
  abstract readonly platform: 'ios' | 'android' | 'mock';
  abstract readonly pairingMode: ScannerPairingMode;
  /** How long `startDiscovery` waits (iOS: pairing window; Android: enumeration). */
  protected abstract readonly discoveryTimeoutMs: number;

  private status: ConnectionStatus = ConnectionStatus.DISCONNECTED;
  private activeDevice: ScannerDevice | null = null;
  private barcodeCallback: ((scan: ScanResult) => void) | null = null;
  private statusCallback:
    | ((status: ConnectionStatus, device: ScannerDevice | null) => void)
    | null = null;
  private errorCallback: ((error: ScannerError) => void) | null = null;
  private deviceFoundCallback: ((device: ScannerDevice) => void) | null = null;
  private readonly subscriptions: ScannerSubscription[];

  constructor(protected readonly native: ScannerNativeModule) {
    this.subscriptions = [
      native.addListener(SCANNER_EVENTS.barcodeReceived, scan => this.barcodeCallback?.(scan)),
      native.addListener(SCANNER_EVENTS.connectionChange, ({ status, device }) => {
        if (STATUSES.has(status)) {
          this.setStatus(status, device ?? (status === 'DISCONNECTED' ? null : this.activeDevice));
        }
      }),
      native.addListener(SCANNER_EVENTS.error, payload =>
        this.errorCallback?.(toScannerError(payload)),
      ),
      native.addListener(SCANNER_EVENTS.deviceFound, device => this.deviceFoundCallback?.(device)),
    ];
  }

  /** Platform checks before discovery (e.g. Bluetooth state on iOS). Throw ScannerAdapterError. */
  protected async beforeDiscovery(): Promise<void> {}

  async startDiscovery(): Promise<ScannerDevice[]> {
    await this.beforeDiscovery();
    try {
      return await this.native.startDiscovery(this.discoveryTimeoutMs);
    } catch (error) {
      throw new ScannerAdapterError(toScannerError(error));
    }
  }

  stopDiscovery(): void {
    this.native.stopDiscovery().catch(() => undefined);
  }

  async connect(device: ScannerDevice): Promise<void> {
    this.setStatus(ConnectionStatus.CONNECTING, device);
    try {
      await this.native.connect(device.id);
      this.setStatus(ConnectionStatus.CONNECTED, device);
    } catch (error) {
      const scannerError = toScannerError(error);
      this.setStatus(ConnectionStatus.ERROR, device);
      throw new ScannerAdapterError(scannerError);
    }
  }

  async disconnect(): Promise<void> {
    try {
      await this.native.disconnect();
    } finally {
      this.setStatus(ConnectionStatus.DISCONNECTED, null);
    }
  }

  onBarcodeReceived(callback: (scan: ScanResult) => void): void {
    this.barcodeCallback = callback;
  }

  offBarcodeReceived(): void {
    this.barcodeCallback = null;
  }

  onConnectionChange(
    callback: (status: ConnectionStatus, device: ScannerDevice | null) => void,
  ): void {
    this.statusCallback = callback;
  }

  onError(callback: (error: ScannerError) => void): void {
    this.errorCallback = callback;
  }

  onDeviceFound(callback: (device: ScannerDevice) => void): void {
    this.deviceFoundCallback = callback;
  }

  getConnectionStatus(): ConnectionStatus {
    return this.status;
  }

  getActiveDevice(): ScannerDevice | null {
    return this.activeDevice;
  }

  async getPairedScanners(): Promise<ScannerDevice[]> {
    try {
      return await this.native.getPairedScanners();
    } catch {
      return [];
    }
  }

  async getPairingImage(type: PairingCodeType): Promise<string> {
    try {
      return await this.native.getPairingImage(type);
    } catch (error) {
      throw new ScannerAdapterError(toScannerError(error));
    }
  }

  async getBluetoothState(): Promise<ScannerBluetoothState> {
    try {
      return await this.native.getBluetoothState();
    } catch {
      return 'unknown';
    }
  }

  async getSdkVersion(): Promise<string> {
    try {
      return await this.native.getSdkVersion();
    } catch {
      return '—';
    }
  }

  /** Releases native listeners (tests). */
  dispose(): void {
    this.subscriptions.forEach(subscription => subscription.remove());
  }

  private setStatus(status: ConnectionStatus, device: ScannerDevice | null): void {
    const changed = status !== this.status || device?.id !== this.activeDevice?.id;
    this.status = status;
    this.activeDevice = device;
    if (changed) {
      this.statusCallback?.(status, device);
    }
  }
}
