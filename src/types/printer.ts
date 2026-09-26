/**
 * Printer domain types. These are the ONLY printer types screens, hooks and stores see —
 * react-native-star-io10 types never leave `src/services/printer`.
 */

/** Physical interface used to reach a printer. */
export type PrinterInterface = 'lan' | 'bluetooth' | 'bluetoothLE' | 'usb';

/**
 * Printer model identifiers. Values match `StarPrinterModel` from react-native-star-io10 so the
 * service can convert without a lookup table, but the app never depends on the SDK enum directly.
 */
export type PrinterModelId =
  | 'Unknown'
  | 'TSP650II'
  | 'TSP700II'
  | 'TSP800II'
  | 'TSP100LAN'
  | 'TSP100IIU_Plus'
  | 'TSP100ECO'
  | 'TSP100IIIW'
  | 'TSP100IIILAN'
  | 'TSP100IIIBI'
  | 'TSP100IIIU'
  | 'TSP100IV'
  | 'TSP100IV_SK'
  | 'mPOP'
  | 'mC_Print2'
  | 'mC_Print3'
  | 'mC_Label2'
  | 'mC_Label3'
  | 'SM_S210i'
  | 'SM_S230i'
  | 'SM_T300'
  | 'SM_T300i'
  | 'SM_T400i'
  | 'SM_L200'
  | 'SM_L300'
  | 'BSC10'
  | 'BSC10II'
  | 'TSP043'
  | 'SP700'
  | 'TUP500'
  | 'SK1_2xx'
  | 'SK1_3xx'
  | 'CD5';

/**
 * Everything needed to reconnect to a printer later. Persisted in the trade-show store.
 * Replaces the legacy `portName` string ("TCP:192.168.1.10", "BT:mC-Print3", ...).
 */
export interface PrinterDescriptor {
  interfaceType: PrinterInterface;
  /** MAC address (LAN), Bluetooth address/name (BT/BLE) or serial number (USB). */
  identifier: string;
  model: PrinterModelId;
  /** LAN MAC address when known; `null` for Bluetooth/USB. */
  macAddress: string | null;
  /** LAN IP address when known (display only; `identifier` is used to connect). */
  ipAddress: string | null;
}

/** How a cash drawer was last opened. */
export type DrawerOpenedMethod = 'byHand' | 'byCommand';

/** App-level snapshot of printer status (mapped from `StarPrinterStatus` + `.detail`). */
export interface PrinterStatusSnapshot {
  hasError: boolean;
  coverOpen: boolean;
  paperEmpty: boolean;
  paperNearEmpty: boolean;
  /** Aggregate drawer open/close signal. */
  drawerOpenCloseSignal: boolean;
  /** Detail fields are `undefined` when the model does not report them. */
  paperPresent: boolean | undefined;
  drawer1OpenCloseSignal: boolean | undefined;
  drawer2OpenCloseSignal: boolean | undefined;
  drawer1OpenedMethod: DrawerOpenedMethod | undefined;
  drawer2OpenedMethod: DrawerOpenedMethod | undefined;
  externalDevice1Connected: boolean | undefined;
  externalDevice2Connected: boolean | undefined;
  /** Raw value reported by the SDK (see `utils/paperWidth.ts`). */
  detectedPaperWidth: number | undefined;
}

/** Error categories surfaced to the UI. Each maps to a user-facing message in `strings.errors`. */
export type PrinterErrorCode =
  | 'permissionDenied'
  | 'notFound'
  | 'communication'
  | 'inUse'
  | 'unprintable'
  | 'unsupportedModel'
  | 'illegalState'
  | 'invalidOperation'
  | 'argument'
  | 'unknown';

export interface PrinterError {
  code: PrinterErrorCode;
  /** Technical detail for logs/debugging. Never shown as-is to end users. */
  detail: string;
  /** Printer status at the time of failure, when the SDK provided one (e.g. cover open). */
  status?: PrinterStatusSnapshot;
}

/** Typed result returned by every PrinterService method. Service methods never throw. */
export type PrinterResult<T> = { ok: true; value: T } | { ok: false; error: PrinterError };

/** Sample receipts offered by the "Test Print" action sheet. */
export type ReceiptType = 'retail' | 'hospitality' | 'label39mm';

/** Receipt layout chosen for a given printer + paper width. */
export type ReceiptLayout = 'threeInch' | 'twoInch' | 'label39mm' | 'label25mm';

/** A print request understood by `PrinterService.print`. */
export type PrintJob = { kind: 'sampleReceipt'; receipt: ReceiptType } | { kind: 'connectionTest' };

/** External device / cash drawer port on the printer. */
export type DrawerChannel = 1 | 2;

/** Result of opening a held printer connection. */
export interface PrinterSessionInfo {
  /** Identifies this session, so a stale opener can close only its own session. */
  sessionId: number;
  /** Printer status at open time (initial drawer state). */
  status: PrinterStatusSnapshot;
}

/**
 * Events of a held printer connection (stations, v2.2). Called from SDK callbacks; handlers must not
 * throw.
 */
export interface PrinterSessionEvents {
  /** The connection dropped (the session is already closed when this is called). */
  onConnectionLost: (error: PrinterError) => void;
  /** Cash drawer open/close signal changed (`true` = open, as reported by the printer). */
  onDrawerSignal: (open: boolean) => void;
  /** A USB input device (scanner) was plugged into / unplugged from the printer. */
  onInputDeviceConnected: () => void;
  onInputDeviceDisconnected: () => void;
  /** Raw bytes sent by the input device (a scan, possibly split over several calls). */
  onInputData: (data: number[]) => void;
}

export interface DiscoveryOptions {
  interfaces: PrinterInterface[];
  timeoutMs: number;
  /** Called once per newly found printer while discovery is running. */
  onFound?: (printer: PrinterDescriptor) => void;
}
