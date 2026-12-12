import type {
  DrawerDetailSignals,
  PrinterDescriptor,
  PrinterError,
  PrinterResult,
} from '../../types/printer';
import type { StationLinkState } from '../../types/station';
import { decodeBytes, splitScans } from '../../utils/bytes';
import { NO_PORTS, drawerDetailFromStatus, mergeDrawerPorts } from '../../utils/drawerPorts';
import { printerService, type PrinterService } from '../printer/PrinterService';
import { ScannerService } from '../scanners/ScannerService';

/**
 * Holds station printer connections for the Trade Show session (v2.2).
 *
 * A connected station keeps its printer open (`PrinterService.openSession`), so the cash drawers'
 * open/close signals (channel 2 only on models with detailed drawer status) and a USB scanner
 * plugged into the printer (input device) are reported live.
 * Print and drawer jobs for that printer run over the held connection. Unexpected drops are retried
 * automatically (2 / 4 / 8 s, like scales); while retrying the status is `reconnecting`.
 *
 * State is exposed through `subscribe` + snapshot getters (for `useSyncExternalStore`).
 */

export interface StationConnectOptions {
  /** Listen for a USB scanner plugged into the printer (station scanner in "via printer" mode). */
  inputDevice: boolean;
}

export interface StationConnectionManagerOptions {
  reconnectDelaysMs: readonly number[];
  /** Emits a complete scan from a printer-connected scanner. */
  onScan: (data: string) => void;
  /** How long an unterminated scan waits for more bytes before it is emitted anyway. */
  scanFlushMs: number;
  /**
   * While connected, re-read the status this often (ms) to pick up drawer ports plugged in / out
   * even if the device doesn't send a drawer status event. Omit to rely on events only.
   */
  statusPollMs?: number;
}

export const IDLE_STATION: StationLinkState = {
  status: 'idle',
  drawerOpen: null,
  drawer2Open: null,
  drawerPorts: NO_PORTS,
  inputDeviceConnected: null,
  errorCode: null,
};

interface Link {
  printer: PrinterDescriptor;
  options: StationConnectOptions;
  state: StationLinkState;
  wanted: boolean;
  attempt: number;
  retryTimer: ReturnType<typeof setTimeout> | null;
  generation: number;
  scanBuffer: string;
  flushTimer: ReturnType<typeof setTimeout> | null;
  pollTimer: ReturnType<typeof setInterval> | null;
}

export class StationConnectionManager {
  private readonly links = new Map<string, Link>();
  private readonly listeners = new Set<() => void>();
  private snapshot: ReadonlyMap<string, StationLinkState> = new Map();

  constructor(
    private readonly printers: Pick<PrinterService, 'openSession' | 'closeSession'> &
      Partial<Pick<PrinterService, 'getStatus'>>,
    private readonly options: StationConnectionManagerOptions,
  ) {}

  /** State of every managed station. A new map whenever any station changes. */
  getStates = (): ReadonlyMap<string, StationLinkState> => this.snapshot;

  getLink = (stationId: string): StationLinkState =>
    this.links.get(stationId)?.state ?? IDLE_STATION;

  /** Printer a station is (or wants to be) connected to; `null` when not wanted. */
  getTarget(stationId: string): PrinterDescriptor | null {
    const link = this.links.get(stationId);
    return link?.wanted ? link.printer : null;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /**
   * Connects a station's printer and keeps it connected. When the station is already connected to
   * the same printer with the same options this is a no-op.
   */
  async connect(
    stationId: string,
    printer: PrinterDescriptor,
    options: StationConnectOptions,
  ): Promise<PrinterResult<void>> {
    const existing = this.links.get(stationId);
    if (
      existing?.wanted &&
      sameDescriptor(existing.printer, printer) &&
      existing.options.inputDevice === options.inputDevice &&
      (existing.state.status === 'connected' || existing.state.status === 'connecting')
    ) {
      return { ok: true, value: undefined };
    }
    if (existing && !sameDescriptor(existing.printer, printer)) {
      await this.release(existing);
    }
    const link: Link = existing ?? {
      printer,
      options,
      state: IDLE_STATION,
      wanted: true,
      attempt: 0,
      retryTimer: null,
      generation: 0,
      scanBuffer: '',
      flushTimer: null,
      pollTimer: null,
    };
    link.printer = printer;
    link.options = options;
    link.wanted = true;
    link.attempt = 0;
    this.clearTimers(link);
    this.links.set(stationId, link);
    return this.attempt(stationId, link, 'connecting');
  }

  /** Disconnects a station and stops auto-reconnect. */
  async disconnect(stationId: string): Promise<void> {
    const link = this.links.get(stationId);
    if (!link) {
      return;
    }
    link.wanted = false;
    this.update(link, { ...IDLE_STATION, status: 'disconnected' });
    await this.release(link);
  }

  /** Disconnects and forgets a station (station deleted). */
  async forget(stationId: string): Promise<void> {
    await this.disconnect(stationId);
    this.links.delete(stationId);
    this.publish();
  }

  /** Disconnects every station (leaving Trade Show, Clear). */
  async disconnectAll(): Promise<void> {
    await Promise.all([...this.links.keys()].map(id => this.disconnect(id)));
  }

  // ---------------------------------------------------------------------------------------------

  private async attempt(
    stationId: string,
    link: Link,
    status: 'connecting' | 'reconnecting',
  ): Promise<PrinterResult<void>> {
    const generation = ++link.generation;
    // The scanner's plugged-in state is re-learned on every connection.
    this.update(link, { ...link.state, status, inputDeviceConnected: null });
    const result = await this.printers.openSession(
      link.printer,
      {
        onConnectionLost: error => {
          if (generation === link.generation && link.wanted) {
            link.generation += 1;
            this.scheduleReconnect(stationId, link, error);
          }
        },
        onDrawerSignal: open => {
          if (generation === link.generation) {
            this.update(link, { ...link.state, drawerOpen: open });
          }
        },
        onDrawerDetail: detail => {
          // Channel 1 keeps following the drawer sensor (`onDrawerSignal`), which every DK-port
          // printer reports; the detail adds channels 2–4 and which ports have a drawer.
          if (generation === link.generation) {
            this.applyDrawerDetail(link, detail);
          }
        },
        onInputDeviceConnected: () => {
          if (generation === link.generation) {
            this.update(link, { ...link.state, inputDeviceConnected: true });
          }
        },
        onInputDeviceDisconnected: () => {
          if (generation === link.generation) {
            this.update(link, { ...link.state, inputDeviceConnected: false });
          }
        },
        onInputData: data => {
          if (generation === link.generation) {
            this.receive(link, data);
          }
        },
      },
      // A user-started connect stops a printer search; background reconnects don't.
      { inputDevice: link.options.inputDevice, stopDiscovery: status === 'connecting' },
    );
    if (generation !== link.generation || !link.wanted) {
      // Disconnected or superseded while opening: release this attempt's session (a newer attempt's
      // session for the same printer is left alone).
      if (result.ok) {
        await this.printers.closeSession(link.printer, result.value.sessionId);
      }
      return result.ok ? { ok: true, value: undefined } : result;
    }
    if (result.ok) {
      link.attempt = 0;
      const opened = result.value.status;
      this.update(link, {
        status: 'connected',
        drawerOpen: opened.drawer1OpenCloseSignal ?? opened.drawerOpenCloseSignal,
        drawer2Open: opened.drawer2OpenCloseSignal ?? null,
        drawerPorts: mergeDrawerPorts(NO_PORTS, drawerDetailFromStatus(opened)),
        inputDeviceConnected: link.state.inputDeviceConnected,
        errorCode: null,
      });
      this.startPolling(link, generation);
      return { ok: true, value: undefined };
    }
    if (status === 'reconnecting') {
      this.scheduleReconnect(stationId, link, result.error);
    } else {
      link.wanted = false;
      this.update(link, { ...IDLE_STATION, status: 'failed', errorCode: result.error.code });
    }
    return result;
  }

  private applyDrawerDetail(link: Link, detail: DrawerDetailSignals): void {
    this.update(link, {
      ...link.state,
      drawer2Open: detail.open[1] ?? link.state.drawer2Open,
      drawerPorts: mergeDrawerPorts(link.state.drawerPorts, detail),
    });
  }

  /** Re-reads the status while connected (see `statusPollMs`). */
  private startPolling(link: Link, generation: number): void {
    const { statusPollMs } = this.options;
    const getStatus = this.printers.getStatus?.bind(this.printers);
    if (!statusPollMs || !getStatus) {
      return;
    }
    if (link.pollTimer) {
      clearInterval(link.pollTimer);
    }
    link.pollTimer = setInterval(() => {
      if (generation !== link.generation || link.state.status !== 'connected') {
        return;
      }
      getStatus(link.printer)
        .then(result => {
          if (result.ok && generation === link.generation && link.state.status === 'connected') {
            this.applyDrawerDetail(link, drawerDetailFromStatus(result.value));
          }
        })
        .catch(() => undefined);
    }, statusPollMs);
  }

  private scheduleReconnect(stationId: string, link: Link, error: PrinterError): void {
    this.clearTimers(link);
    const delay = this.options.reconnectDelaysMs[link.attempt];
    if (delay === undefined || error.code === 'permissionDenied') {
      link.wanted = false;
      this.update(link, { ...IDLE_STATION, status: 'disconnected', errorCode: error.code });
      return;
    }
    link.attempt += 1;
    this.update(link, { ...link.state, status: 'reconnecting', errorCode: error.code });
    const generation = link.generation;
    link.retryTimer = setTimeout(() => {
      link.retryTimer = null;
      if (link.wanted && generation === link.generation) {
        this.attempt(stationId, link, 'reconnecting').catch(() => undefined);
      }
    }, delay);
  }

  /** Buffers input-device bytes and emits each complete scan (CR/LF-terminated or after a pause). */
  private receive(link: Link, data: number[]): void {
    const { scans, rest } = splitScans(link.scanBuffer + decodeBytes(data));
    link.scanBuffer = rest;
    scans.forEach(scan => this.options.onScan(scan));
    if (link.flushTimer) {
      clearTimeout(link.flushTimer);
      link.flushTimer = null;
    }
    if (rest.length > 0) {
      link.flushTimer = setTimeout(() => {
        link.flushTimer = null;
        const pending = link.scanBuffer.replace(/\0/g, '').trim();
        link.scanBuffer = '';
        if (pending) {
          this.options.onScan(pending);
        }
      }, this.options.scanFlushMs);
    }
    if (link.state.inputDeviceConnected !== true) {
      this.update(link, { ...link.state, inputDeviceConnected: true });
    }
  }

  private async release(link: Link): Promise<void> {
    link.generation += 1;
    this.clearTimers(link);
    link.scanBuffer = '';
    await this.printers.closeSession(link.printer);
  }

  private clearTimers(link: Link): void {
    if (link.retryTimer) {
      clearTimeout(link.retryTimer);
      link.retryTimer = null;
    }
    if (link.flushTimer) {
      clearTimeout(link.flushTimer);
      link.flushTimer = null;
    }
    if (link.pollTimer) {
      clearInterval(link.pollTimer);
      link.pollTimer = null;
    }
  }

  private update(link: Link, state: StationLinkState): void {
    link.state = state;
    this.publish();
  }

  private publish(): void {
    this.snapshot = new Map([...this.links].map(([id, link]) => [id, link.state]));
    this.listeners.forEach(listener => listener());
  }
}

function sameDescriptor(a: PrinterDescriptor, b: PrinterDescriptor): boolean {
  return a.interfaceType === b.interfaceType && a.identifier === b.identifier;
}

/** App-wide station connections. Used through `useStationStates`. */
export const stationConnections = new StationConnectionManager(printerService, {
  reconnectDelaysMs: [2_000, 4_000, 8_000],
  scanFlushMs: 150,
  onScan: data => ScannerService.emitExternalScan(data),
});

/**
 * App-wide mC-Connect Drawer connections (v2.3), keyed by trade-show item id. Same held link as a
 * station (drawer events, auto-reconnect), plus a status poll so drawers plugged in later show up.
 */
export const drawerControllerConnections = new StationConnectionManager(printerService, {
  reconnectDelaysMs: [2_000, 4_000, 8_000],
  scanFlushMs: 150,
  onScan: () => undefined,
  statusPollMs: 3_000,
});

/**
 * POS Shop connections (v2.5), separate from Trade Show (which releases its own links when it
 * closes), keyed by `POS_LINK`:
 * - `posConnections` holds the POS printer (drawer signal, scanner via printer);
 * - `posDrawerConnections` holds an mC-Connect Drawer when the POS drawer is on one (status poll so
 *   its drawer ports stay current).
 */
export const POS_LINK = 'pos';

export const posConnections = new StationConnectionManager(printerService, {
  reconnectDelaysMs: [2_000, 4_000, 8_000],
  scanFlushMs: 150,
  onScan: data => ScannerService.emitExternalScan(data),
});

export const posDrawerConnections = new StationConnectionManager(printerService, {
  reconnectDelaysMs: [2_000, 4_000, 8_000],
  scanFlushMs: 150,
  onScan: () => undefined,
  statusPollMs: 3_000,
});
