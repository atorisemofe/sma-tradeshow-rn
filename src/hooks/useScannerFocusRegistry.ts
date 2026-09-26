import { createContext, useContext, useState } from 'react';
import { appConfig } from '../config/appConfig';
import type { ScanResult } from '../types/scanner';

/** What a scanner-aware field registers. */
export interface ScannerFieldRegistration {
  onScan: (scan: ScanResult) => void;
  /** Receive a scan that arrived while no field was focused, when this field gains focus. */
  bufferScans: boolean;
}

/**
 * App-level registry of mounted scanner-aware fields. Tracks which field is focused and dispatches
 * each scan to that field only. With no focused field the last scan is held (for `scanBufferTtlMs`)
 * and delivered to the next field that gains focus with `bufferScans`.
 */
export class ScannerFocusRegistry {
  private readonly fields = new Map<string, ScannerFieldRegistration>();
  private focusedId: string | null = null;
  private buffered: { scan: ScanResult; at: number } | null = null;
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly bufferTtlMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  /** Registers (or updates) a field. Returns an unregister function that only removes this registration. */
  register(fieldId: string, registration: ScannerFieldRegistration): () => void {
    this.fields.set(fieldId, registration);
    return () => {
      if (this.fields.get(fieldId) === registration) {
        this.fields.delete(fieldId);
        if (this.focusedId === fieldId) {
          this.setFocused(null);
        }
      }
    };
  }

  focus(fieldId: string): void {
    this.setFocused(fieldId);
    const field = this.fields.get(fieldId);
    const buffered = this.takeBuffered();
    if (field && buffered) {
      if (field.bufferScans) {
        field.onScan(buffered);
      } else {
        this.buffered = { scan: buffered, at: this.now() };
      }
    }
  }

  blur(fieldId: string): void {
    if (this.focusedId === fieldId) {
      this.setFocused(null);
    }
  }

  /** Routes a scan to the focused field, or buffers it. */
  dispatch(scan: ScanResult): void {
    const field = this.focusedId ? this.fields.get(this.focusedId) : undefined;
    if (field) {
      field.onScan(scan);
    } else {
      this.buffered = { scan, at: this.now() };
    }
  }

  getFocusedField = (): string | null => this.focusedId;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Number of registered fields (tests / diagnostics). */
  get size(): number {
    return this.fields.size;
  }

  private takeBuffered(): ScanResult | null {
    const buffered = this.buffered;
    this.buffered = null;
    if (!buffered || this.now() - buffered.at > this.bufferTtlMs) {
      return null;
    }
    return buffered.scan;
  }

  private setFocused(fieldId: string | null): void {
    if (this.focusedId !== fieldId) {
      this.focusedId = fieldId;
      this.listeners.forEach(listener => listener());
    }
  }
}

export const ScannerFocusContext = createContext<ScannerFocusRegistry | null>(null);

/** Creates the app's registry once (used by ScannerProvider; never re-created). */
export function useScannerFocusRegistry(): ScannerFocusRegistry {
  const [registry] = useState(() => new ScannerFocusRegistry(appConfig.scanner.scanBufferTtlMs));
  return registry;
}

/** The registry from context (`null` outside ScannerProvider). */
export function useScannerFocusRegistryContext(): ScannerFocusRegistry | null {
  return useContext(ScannerFocusContext);
}
