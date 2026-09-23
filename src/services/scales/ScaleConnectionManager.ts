import type {
  ScaleDescriptor,
  ScaleError,
  ScaleLinkState,
  ScaleLinkStatus,
  ScaleResult,
} from '../../types/scale';
import { ScaleService, type ScaleServiceImpl } from './ScaleService';

/**
 * Holds scale connections for the whole Trade Show session (v2 connection lifetime).
 *
 * A scale connected from its Trade Show row stays connected when Scale Output closes. It is only
 * disconnected when the user taps Disconnect, removes the item / clears the list, or leaves Trade
 * Show mode. Unexpected drops are retried automatically; while retrying the status is `reconnecting`.
 *
 * State is exposed through `subscribe` + snapshot getters (for `useSyncExternalStore`). Readings
 * update `getLink(id)` only; `getStatuses()` changes only when a status changes, so the Trade Show
 * list doesn't re-render on every weight reading.
 */

export interface ScaleConnectionManagerOptions {
  /** Delays before each automatic reconnect attempt; its length is the number of attempts. */
  reconnectDelaysMs: readonly number[];
}

const DEFAULT_OPTIONS: ScaleConnectionManagerOptions = {
  reconnectDelaysMs: [2_000, 4_000, 8_000],
};

export const IDLE_LINK: ScaleLinkState = { status: 'idle', reading: null, error: null };

interface Link {
  descriptor: ScaleDescriptor;
  state: ScaleLinkState;
  /** The user wants this scale connected (cleared by `disconnect`). */
  wanted: boolean;
  attempt: number;
  retryTimer: ReturnType<typeof setTimeout> | null;
  /** Increments on every connect/disconnect so late results of older attempts are ignored. */
  generation: number;
}

export class ScaleConnectionManager {
  private readonly links = new Map<string, Link>();
  private readonly listeners = new Set<() => void>();
  private statuses: ReadonlyMap<string, ScaleLinkStatus> = new Map();
  private unsubscribeService: (() => void) | null = null;

  constructor(
    private readonly service: ScaleServiceImpl,
    private readonly options: ScaleConnectionManagerOptions = DEFAULT_OPTIONS,
  ) {}

  /** Current state of one scale (`IDLE_LINK` when not managed). Stable until it changes. */
  getLink = (id: string): ScaleLinkState => this.links.get(id)?.state ?? IDLE_LINK;

  /** Status of every managed scale. A new map only when some status changes. */
  getStatuses = (): ReadonlyMap<string, ScaleLinkStatus> => this.statuses;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /**
   * Connects (or keeps) a scale connected. No-op when it is already connected or connecting.
   * @returns The result of the first attempt.
   */
  async connect(descriptor: ScaleDescriptor): Promise<ScaleResult<void>> {
    this.ensureServiceSubscription();
    const existing = this.links.get(descriptor.id);
    if (
      existing?.wanted &&
      existing.state.status !== 'failed' &&
      existing.state.status !== 'disconnected'
    ) {
      return { ok: true, value: undefined };
    }
    const link: Link = existing ?? {
      descriptor,
      state: IDLE_LINK,
      wanted: true,
      attempt: 0,
      retryTimer: null,
      generation: 0,
    };
    link.descriptor = descriptor;
    link.wanted = true;
    link.attempt = 0;
    this.clearRetry(link);
    this.links.set(descriptor.id, link);
    return this.attempt(link, 'connecting');
  }

  /** Disconnects and stops auto-reconnect. The pairing (kept by the caller) is not affected. */
  async disconnect(id: string): Promise<void> {
    const link = this.links.get(id);
    if (!link) {
      return;
    }
    link.wanted = false;
    link.generation += 1;
    this.clearRetry(link);
    this.update(link, { status: 'disconnected', reading: null, error: null });
    await this.service.disconnect(id);
  }

  /** Disconnects every managed scale (leaving Trade Show mode, Clear). */
  async disconnectAll(): Promise<void> {
    await Promise.all([...this.links.keys()].map(id => this.disconnect(id)));
  }

  /** Disconnects and forgets a scale entirely (item removed). */
  async forget(id: string): Promise<void> {
    await this.disconnect(id);
    this.links.delete(id);
    this.publishStatuses();
    this.notify();
  }

  zero(id: string): Promise<ScaleResult<void>> {
    return this.service.zero(id);
  }

  // ---------------------------------------------------------------------------------------------

  private async attempt(
    link: Link,
    status: 'connecting' | 'reconnecting',
  ): Promise<ScaleResult<void>> {
    const generation = ++link.generation;
    this.update(link, { ...link.state, status });
    const result = await this.service.connect(link.descriptor);
    if (generation !== link.generation || !link.wanted) {
      // Disconnected (or superseded) while connecting: release the scale if we got it.
      if (result.ok && !link.wanted) {
        await this.service.disconnect(link.descriptor.id);
      }
      return result;
    }
    if (result.ok || result.error.code === 'ALREADY_CONNECTED') {
      link.attempt = 0;
      this.update(link, { status: 'connected', reading: link.state.reading, error: null });
      return { ok: true, value: undefined };
    }
    if (status === 'reconnecting') {
      this.scheduleReconnect(link, result.error);
    } else {
      link.wanted = false;
      this.update(link, { status: 'failed', reading: null, error: result.error });
    }
    return result;
  }

  private scheduleReconnect(link: Link, error: ScaleError | null): void {
    const delay = this.options.reconnectDelaysMs[link.attempt];
    if (
      delay === undefined ||
      (error !== null && !error.recoverable && error.code !== 'UNEXPECTED')
    ) {
      // Out of attempts (or a permanent error): stop and let the user reconnect.
      link.wanted = false;
      this.update(link, { status: 'disconnected', reading: null, error });
      return;
    }
    link.attempt += 1;
    this.update(link, { status: 'reconnecting', reading: null, error });
    const generation = link.generation;
    link.retryTimer = setTimeout(() => {
      link.retryTimer = null;
      if (link.wanted && generation === link.generation) {
        this.attempt(link, 'reconnecting').catch(() => undefined);
      }
    }, delay);
  }

  private ensureServiceSubscription(): void {
    if (this.unsubscribeService) {
      return;
    }
    this.unsubscribeService = this.service.subscribe({
      onReading: reading => {
        const link = this.links.get(reading.id);
        if (link?.wanted && link.state.status === 'connected') {
          this.update(link, { ...link.state, reading });
        }
      },
      onConnect: id => {
        const link = this.links.get(id);
        if (link?.wanted && link.state.status !== 'connected') {
          link.attempt = 0;
          this.update(link, { status: 'connected', reading: link.state.reading, error: null });
        }
      },
      onDisconnect: (id, reason, error) => {
        const link = this.links.get(id);
        if (!link || reason === 'requested' || !link.wanted) {
          return;
        }
        link.generation += 1;
        this.scheduleReconnect(link, error ?? null);
      },
    });
  }

  private clearRetry(link: Link): void {
    if (link.retryTimer) {
      clearTimeout(link.retryTimer);
      link.retryTimer = null;
    }
  }

  private update(link: Link, state: ScaleLinkState): void {
    const statusChanged = link.state.status !== state.status;
    link.state = state;
    if (statusChanged) {
      this.publishStatuses();
    }
    this.notify();
  }

  private publishStatuses(): void {
    this.statuses = new Map([...this.links].map(([id, link]) => [id, link.state.status]));
  }

  private notify(): void {
    this.listeners.forEach(listener => listener());
  }
}

/** App-wide scale connections. Used through `useScaleLink` / `useScaleLinkStatuses`. */
export const scaleConnections = new ScaleConnectionManager(ScaleService);
