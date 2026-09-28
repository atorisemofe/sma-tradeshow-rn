import type { DrawerDetailSignals, PrinterStatusSnapshot } from '../types/printer';
import type { DrawerPortState } from '../types/station';

/**
 * Per-channel drawer ports (channels 1–4) of a held printer / mC-Connect Drawer connection, from the
 * detailed drawer status. Pure helpers, shared by `PrinterService` and `StationConnectionManager`.
 */

function readSignal(detail: unknown, key: string): boolean | undefined {
  if (typeof detail !== 'object' || detail === null) {
    return undefined;
  }
  const value = (detail as Record<string, unknown>)[key];
  return typeof value === 'boolean' ? value : undefined;
}

/**
 * Per-channel drawer signals from `DrawerDelegate.onStatusChanged`. The SDK passes the plain object
 * sent by the native module (not a `StarPrinterStatusDetail` instance), with unsupported fields as
 * `null`; anything that isn't a boolean is "not reported".
 */
export function mapDrawerDetail(detail: unknown): DrawerDetailSignals {
  const at = (key: string): boolean | undefined => readSignal(detail, key);
  return {
    open: [
      at('drawer1OpenCloseSignal'),
      at('drawer2OpenCloseSignal'),
      at('drawer3OpenCloseSignal'),
      at('drawer4OpenCloseSignal'),
    ],
    connected: [
      at('externalDevice1Connected'),
      at('externalDevice2Connected'),
      at('externalDevice3Connected'),
      at('externalDevice4Connected'),
    ],
  };
}

/** The same per-channel signals, from a status snapshot (open time / polling). */
export function drawerDetailFromStatus(status: PrinterStatusSnapshot): DrawerDetailSignals {
  return {
    open: [
      status.drawer1OpenCloseSignal,
      status.drawer2OpenCloseSignal,
      status.drawer3OpenCloseSignal,
      status.drawer4OpenCloseSignal,
    ],
    connected: [
      status.externalDevice1Connected,
      status.externalDevice2Connected,
      status.externalDevice3Connected,
      status.externalDevice4Connected,
    ],
  };
}

export const NO_PORTS: readonly DrawerPortState[] = [1, 2, 3, 4].map(() => ({
  connected: null,
  open: null,
}));

/** Ports updated with every signal the device reported (unreported ones keep their value). */
export function mergeDrawerPorts(
  ports: readonly DrawerPortState[],
  detail: DrawerDetailSignals,
): DrawerPortState[] {
  return ports.map((port, index) => ({
    connected: detail.connected[index] ?? port.connected,
    open: detail.open[index] ?? port.open,
  }));
}
