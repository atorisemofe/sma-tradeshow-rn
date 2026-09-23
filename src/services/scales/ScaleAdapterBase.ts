import {
  SCALE_EVENTS,
  type NativeDiscoveredScale,
  type ScaleNativeModule,
} from '../../native/ScaleNativeModule';
import type {
  BluetoothState,
  ScaleDescriptor,
  ScaleOperation,
  ScaleResult,
} from '../../types/scale';
import type { IScaleAdapter, ScaleDiscoveryOptions, ScaleEventHandlers } from './IScaleAdapter';
import { scaleError, toScaleError } from './scaleErrors';

export function toDescriptor(scale: NativeDiscoveredScale): ScaleDescriptor {
  return {
    id: scale.id,
    name: scale.name.length > 0 ? scale.name : scale.id,
    interfaceType: scale.interface,
    scaleType: scale.scaleType,
  };
}

/**
 * Shared adapter logic: calls the native module, converts rejections into `ScaleResult`, and
 * normalises events. Subclasses add platform checks in `beforeDiscovery` / `beforeConnect`.
 */
export abstract class ScaleAdapterBase implements IScaleAdapter {
  abstract readonly platform: 'ios' | 'android';

  constructor(protected readonly native: ScaleNativeModule) {}

  get isMock(): boolean {
    return this.native.isMock;
  }

  abstract isSupported(): boolean;

  /** Platform checks before scanning (permissions, Bluetooth state). */
  protected abstract beforeDiscovery(): Promise<ScaleResult<void>>;

  /** Platform checks before connecting to `scale`. */
  protected abstract beforeConnect(scale: ScaleDescriptor): Promise<ScaleResult<void>>;

  async discover(options: ScaleDiscoveryOptions): Promise<ScaleResult<ScaleDescriptor[]>> {
    const unsupported = this.unsupported<ScaleDescriptor[]>('discover');
    if (unsupported) {
      return unsupported;
    }
    const ready = await this.beforeDiscovery();
    if (!ready.ok) {
      return ready;
    }
    const seen = new Set<string>();
    const subscription = this.native.addListener(SCALE_EVENTS.discoverScale, scale => {
      if (!seen.has(scale.id)) {
        seen.add(scale.id);
        options.onFound?.(toDescriptor(scale));
      }
    });
    try {
      const found = await this.native.startDiscovery(options.timeoutMs);
      const unique = new Map(found.map(scale => [scale.id, toDescriptor(scale)]));
      return { ok: true, value: [...unique.values()] };
    } catch (error) {
      return { ok: false, error: toScaleError(error, 'discover') };
    } finally {
      subscription.remove();
    }
  }

  async stopDiscovery(): Promise<void> {
    try {
      await this.native.stopDiscovery();
    } catch {
      // Stopping an idle scan is harmless.
    }
  }

  async connect(scale: ScaleDescriptor): Promise<ScaleResult<void>> {
    const unsupported = this.unsupported<void>('connect', scale.id);
    if (unsupported) {
      return unsupported;
    }
    const ready = await this.beforeConnect(scale);
    if (!ready.ok) {
      return ready;
    }
    await this.stopDiscovery();
    return this.call('connect', scale.id, () => this.native.connect(scale.id, scale.interfaceType));
  }

  disconnect(id: string): Promise<ScaleResult<void>> {
    return this.call('disconnect', id, () => this.native.disconnect(id));
  }

  zero(id: string): Promise<ScaleResult<void>> {
    return this.call('zero', id, () => this.native.zero(id));
  }

  async getBluetoothState(): Promise<BluetoothState> {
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

  subscribe(handlers: ScaleEventHandlers): () => void {
    const subscriptions = [
      this.native.addListener(SCALE_EVENTS.readScaleData, reading => handlers.onReading?.(reading)),
      this.native.addListener(SCALE_EVENTS.connectScale, ({ id }) => handlers.onConnect?.(id)),
      this.native.addListener(SCALE_EVENTS.disconnectScale, ({ id, reason, error }) =>
        handlers.onDisconnect?.(
          id,
          reason,
          error ? toScaleError(error, 'disconnect', id) : undefined,
        ),
      ),
      this.native.addListener(SCALE_EVENTS.error, error =>
        handlers.onError?.(toScaleError(error, error.operation ?? 'read')),
      ),
      this.native.addListener(SCALE_EVENTS.bluetoothStateChange, ({ state }) =>
        handlers.onBluetoothStateChange?.(state),
      ),
    ];
    return () => subscriptions.forEach(subscription => subscription.remove());
  }

  private unsupported<T>(operation: ScaleOperation, id?: string): ScaleResult<T> | null {
    return this.isSupported()
      ? null
      : {
          ok: false,
          error: scaleError(
            'UNSUPPORTED_PLATFORM',
            operation,
            'Scales need Android 9 or later',
            id,
          ),
        };
  }

  private async call(
    operation: ScaleOperation,
    id: string,
    task: () => Promise<void>,
  ): Promise<ScaleResult<void>> {
    try {
      await task();
      return { ok: true, value: undefined };
    } catch (error) {
      return { ok: false, error: toScaleError(error, operation, id) };
    }
  }
}
