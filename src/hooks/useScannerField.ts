import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import type { TextInputInstance } from 'react-native';
import type { ScanResult } from '../types/scanner';
import { useScannerFocusRegistryContext } from './useScannerFocusRegistry';

export interface UseScannerFieldOptions {
  /** Unique id for this field (e.g. 'productBarcode'). */
  fieldId: string;
  /** Called with each scan while this field is focused. The caller decides what to do with it. */
  onScan: (result: ScanResult) => void;
  /** Call `onSubmit` right after `onScan` (e.g. run the search). */
  autoSubmit?: boolean;
  onSubmit?: (result: ScanResult) => void;
  /** Clear the native input before `onScan` runs (for uncontrolled inputs). */
  clearOnScan?: boolean;
  /** Receive a scan that arrived while no field was focused when this field gains focus (default true). */
  bufferScans?: boolean;
}

export interface UseScannerFieldResult {
  inputRef: React.RefObject<TextInputInstance | null>;
  isFocused: boolean;
  /** Spread on the TextInput so the registry knows when it is focused: `<TextInput ref={inputRef} {...focusProps} />`. */
  focusProps: { onFocus: () => void; onBlur: () => void };
}

/**
 * Makes a TextInput a scanner target. Only the focused field receives scans; the registration is
 * removed on unmount. Works as a no-op outside ScannerProvider.
 */
export function useScannerField(options: UseScannerFieldOptions): UseScannerFieldResult {
  const { fieldId, bufferScans = true } = options;
  const registry = useScannerFocusRegistryContext();
  const inputRef = useRef<TextInputInstance | null>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => {
    if (!registry) {
      return undefined;
    }
    return registry.register(fieldId, {
      bufferScans,
      onScan: scan => {
        const current = optionsRef.current;
        if (current.clearOnScan) {
          inputRef.current?.clear();
        }
        current.onScan(scan);
        if (current.autoSubmit) {
          current.onSubmit?.(scan);
        }
      },
    });
  }, [bufferScans, fieldId, registry]);

  const subscribe = useCallback(
    (listener: () => void) => (registry ? registry.subscribe(listener) : () => undefined),
    [registry],
  );
  const isFocused = useSyncExternalStore(
    subscribe,
    () => registry?.getFocusedField() === fieldId,
    () => false,
  );

  const onFocus = useCallback(() => registry?.focus(fieldId), [fieldId, registry]);
  const onBlur = useCallback(() => registry?.blur(fieldId), [fieldId, registry]);

  return { inputRef, isFocused, focusProps: { onFocus, onBlur } };
}
