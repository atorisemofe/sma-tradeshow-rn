/**
 * Stations (v2.2): a printer with up to two optional cash drawers (on its DK port, channels 1 and 2)
 * and an optional scanner, connected together. The station's printer connection is held open while
 * the station is connected.
 */

/** How a station's scanner reaches the app. */
export type StationScannerMode =
  /** A USB scanner plugged into the station's printer (StarXpand input device). */
  | 'printer'
  /** The scanner's own connection (StarSCAN: BLE on iPad, USB on Android). */
  | 'direct';

export interface Station {
  id: string;
  /** Editable, e.g. "Front counter". */
  name: string;
  /** Trade-show item id of the station printer (required). */
  printerItemId: string;
  /** Cash drawer on the printer's DK port, drawer channel 1 (trade-show item id), or `null`. */
  drawerItemId: string | null;
  /**
   * Second cash drawer on the same DK port (Y-splitter cable), drawer channel 2, or `null` (v2.3).
   * Independent of `drawerItemId`: each slot matches how its drawer is cabled.
   */
  drawer2ItemId: string | null;
  /** Trade-show item id of the scanner, or `null`. */
  scannerItemId: string | null;
  scannerMode: StationScannerMode;
  /** Keep the station connected / reconnect it when Trade Show opens. Cleared by Disconnect. */
  autoConnect: boolean;
}

/** One drawer port of a held connection. */
export interface DrawerPortState {
  /** A drawer is plugged into this port; `null` until reported. */
  connected: boolean | null;
  /** Drawer open/close signal; `null` until reported. */
  open: boolean | null;
}

/** Held-connection state of a station (see `StationConnectionManager`). */
export type StationLinkStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'failed';

export interface StationLinkState {
  status: StationLinkStatus;
  /** Drawer open/close signal (channel 1 / the printer's drawer sensor); `null` until known. */
  drawerOpen: boolean | null;
  /**
   * Channel 2 drawer open/close signal; `null` unless the printer reports it (detailed drawer
   * status, supported by some models only).
   */
  drawer2Open: boolean | null;
  /**
   * Per-channel drawer ports (index 0 = channel 1), from the detailed drawer status: used by the
   * mC-Connect Drawer (up to four drawers). `null` = not reported.
   */
  drawerPorts: readonly DrawerPortState[];
  /** Scanner plugged into the printer: `null` until the printer reports it. */
  inputDeviceConnected: boolean | null;
  /** Last connection error (printer error code), for the card's message. */
  errorCode: string | null;
}

/** One entry of the Trade Show list: a standalone product row or a station card. */
export type TradeShowEntry =
  | { kind: 'item'; key: string; itemId: string }
  | { kind: 'station'; key: string; stationId: string };
