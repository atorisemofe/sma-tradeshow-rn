import { createScannerMockModule, type ScannerMockModule } from '../../native/ScannerMockModule';
import { ScannerAdapterBase } from './ScannerAdapterBase';

/**
 * Mock adapter (development without hardware, simulator/emulator, tests). Fully implements
 * IScannerAdapter and adds hooks to fire scans and simulate connection changes.
 */
export class ScannerMockAdapter extends ScannerAdapterBase {
  readonly platform = 'mock' as const;
  readonly pairingMode = 'list' as const;
  protected readonly discoveryTimeoutMs = 1_000;

  constructor(private readonly mock: ScannerMockModule = createScannerMockModule()) {
    super(mock);
  }

  /** Fires a scan as if a scanner read `data`. */
  triggerScan(data: string, symbology = 'UNKNOWN'): void {
    this.mock.triggerScan(data, symbology);
  }

  simulateConnectionLoss(): void {
    this.mock.simulateConnectionLoss();
  }

  simulateReconnect(): void {
    this.mock.simulateReconnect();
  }

  denyNextConnect(): void {
    this.mock.denyNextConnect();
  }
}
