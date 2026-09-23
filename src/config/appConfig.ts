import type { PrinterInterface } from '../types/printer';

/**
 * Tunable runtime settings. Centralised so behaviour can be adjusted without touching screens.
 */
export const appConfig = {
  printer: {
    /** Interfaces searched by the Devices screen (legacy "ALL:" target). */
    discoveryInterfaces: ['lan', 'bluetooth', 'bluetoothLE', 'usb'] as PrinterInterface[],
    /** Interfaces searched when connecting a standalone cash drawer (CD5: USB on Android). */
    drawerDiscoveryInterfaces: ['usb'] as PrinterInterface[],
    /** Discovery duration. The legacy SDK blocked the UI for a similar period. */
    discoveryTimeoutMs: 10_000,
    /** Connection timeout (legacy `ioTimeoutMillis: 10000`). */
    openTimeoutMs: 10_000,
    /** Device Status refresh interval (legacy 5 s timer). */
    statusPollIntervalMs: 5_000,
    /**
     * Printable width used for the 39 mm label layout on non-label printers.
     * Replaces the raw `ESC RS A 5` print-area command. TODO(hardware): verify on an mC-Label3.
     */
    label39mmPrintableAreaMm: 36,
  },
  scale: {
    /** Scale discovery duration (the StarMgsIO SDKs scan until stopped). */
    discoveryTimeoutMs: 10_000,
    /**
     * Use the in-app mock scale instead of the native StarMgsIO module (demo on a simulator).
     * The mock is also used automatically when the native module isn't linked.
     */
    useMock: false,
  },
  storage: {
    /** AsyncStorage database name for persisted app state. */
    databaseName: 'sma-marketing',
    tradeShowKey: 'trade-show',
  },
} as const;
