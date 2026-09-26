import type {
  ConnectionStatus,
  PairingCodeType,
  ScanResult,
  ScannerBluetoothState,
  ScannerDevice,
  ScannerError,
  ScannerPairingMode,
} from '../../types/scanner';

/**
 * Platform adapter over the StarSCAN native module (iOS BLE, Android USB, or the mock).
 * `ScannerService` picks one by `Platform.OS`; the rest of the app never uses an adapter directly.
 * Lifecycle methods reject with `ScannerAdapterError` (whose `.error` is a `ScannerError`).
 */
export interface IScannerAdapter {
  readonly platform: 'ios' | 'android' | 'mock';
  /** iOS shows a pairing barcode; Android / mock list devices. */
  readonly pairingMode: ScannerPairingMode;

  // Lifecycle
  /** BLE pairing window on iOS, USB enumeration on Android. */
  startDiscovery(): Promise<ScannerDevice[]>;
  stopDiscovery(): void;
  connect(device: ScannerDevice): Promise<void>;
  disconnect(): Promise<void>;

  // Events (one callback each; ScannerService fans out to the app)
  onBarcodeReceived(callback: (scan: ScanResult) => void): void;
  offBarcodeReceived(): void;
  onConnectionChange(callback: (status: ConnectionStatus, device: ScannerDevice | null) => void): void;
  onError(callback: (error: ScannerError) => void): void;
  onDeviceFound(callback: (device: ScannerDevice) => void): void;

  // State
  getConnectionStatus(): ConnectionStatus;
  getActiveDevice(): ScannerDevice | null;

  // Platform helpers
  /** iOS: scanners already paired/connected to this iPad. Others: []. Never throws. */
  getPairedScanners(): Promise<ScannerDevice[]>;
  /** iOS: base64 PNG pairing barcode. Others reject NOT_AVAILABLE. */
  getPairingImage(type: PairingCodeType): Promise<string>;
  getBluetoothState(): Promise<ScannerBluetoothState>;
  getSdkVersion(): Promise<string>;
}
