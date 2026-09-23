import { Platform } from 'react-native';
import { appConfig } from '../../config/appConfig';
import { createScaleMockModule } from '../../native/ScaleMockModule';
import { scaleNativeModule } from '../../native/ScaleNativeModule';
import type { BluetoothState, ScaleDescriptor, ScaleResult } from '../../types/scale';
import type { IScaleAdapter, ScaleDiscoveryOptions, ScaleEventHandlers } from './IScaleAdapter';
import { ScaleAndroidAdapter } from './ScaleAndroidAdapter';
import { ScaleIOSAdapter } from './ScaleIOSAdapter';

/**
 * The app's only entry point to scales. Wraps the platform adapter and adds cross-cutting rules:
 * one discovery at a time and one connect per scale at a time. Methods never throw.
 * Screens use it through hooks (`useScaleDiscovery`, `useScaleOutput`).
 */
export class ScaleServiceImpl {
  private discoveryRun = 0;
  private readonly connecting = new Map<string, Promise<ScaleResult<void>>>();

  constructor(private readonly adapter: IScaleAdapter) {}

  get platform(): 'ios' | 'android' {
    return this.adapter.platform;
  }

  /** `true` when using the in-app mock (no native scale module). */
  get isMock(): boolean {
    return this.adapter.isMock;
  }

  /** Whether scales can be used on this device at all. */
  isSupported(): boolean {
    return this.adapter.isSupported();
  }

  /**
   * Scans for scales for `timeoutMs`, reporting each through `onFound`.
   * Starting a new discovery supersedes a running one (its `onFound` stops firing).
   */
  async discover(options: ScaleDiscoveryOptions): Promise<ScaleResult<ScaleDescriptor[]>> {
    const run = ++this.discoveryRun;
    return this.adapter.discover({
      timeoutMs: options.timeoutMs,
      onFound: scale => {
        if (run === this.discoveryRun) {
          options.onFound?.(scale);
        }
      },
    });
  }

  stopDiscovery(): Promise<void> {
    this.discoveryRun += 1;
    return this.adapter.stopDiscovery();
  }

  /** Connects; concurrent calls for the same scale share one attempt. */
  connect(scale: ScaleDescriptor): Promise<ScaleResult<void>> {
    const pending = this.connecting.get(scale.id);
    if (pending) {
      return pending;
    }
    const attempt = this.adapter.connect(scale).finally(() => this.connecting.delete(scale.id));
    this.connecting.set(scale.id, attempt);
    return attempt;
  }

  disconnect(id: string): Promise<ScaleResult<void>> {
    return this.adapter.disconnect(id);
  }

  /** Zero point adjustment. MG scales reject it while the reading is unstable (`REQUEST_REJECTED`). */
  zero(id: string): Promise<ScaleResult<void>> {
    return this.adapter.zero(id);
  }

  getBluetoothState(): Promise<BluetoothState> {
    return this.adapter.getBluetoothState();
  }

  getSdkVersion(): Promise<string> {
    return this.adapter.getSdkVersion();
  }

  /** Subscribes to normalised scale events; returns an unsubscribe function. */
  subscribe(handlers: ScaleEventHandlers): () => void {
    return this.adapter.subscribe(handlers);
  }
}

const native = appConfig.scale.useMock ? createScaleMockModule() : scaleNativeModule;

const adapter: IScaleAdapter =
  Platform.OS === 'ios' ? new ScaleIOSAdapter(native) : new ScaleAndroidAdapter(native);

/** App-wide scale service. The rest of the app imports this — never an adapter directly. */
export const ScaleService = new ScaleServiceImpl(adapter);
