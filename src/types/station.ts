/**
 * Stations (v2.2): a printer with an optional cash drawer (on its DK port) and an optional scanner,
 * connected together. The station's printer connection is held open while the station is connected.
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
  /** Trade-show item id of the cash drawer cabled to the printer's DK port (port 1), or `null`. */
  drawerItemId: string | null;
  /** Trade-show item id of the scanner, or `null`. */
  scannerItemId: string | null;
  scannerMode: StationScannerMode;
  /** Keep the station connected / reconnect it when Trade Show opens. Cleared by Disconnect. */
  autoConnect: boolean;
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
  /** Drawer open/close signal; `null` until known (or no drawer). */
  drawerOpen: boolean | null;
  /** Scanner plugged into the printer: `null` until the printer reports it. */
  inputDeviceConnected: boolean | null;
  /** Last connection error (printer error code), for the card's message. */
  errorCode: string | null;
}

/** One entry of the Trade Show list: a standalone product row or a station card. */
export type TradeShowEntry =
  | { kind: 'item'; key: string; itemId: string }
  | { kind: 'station'; key: string; stationId: string };
