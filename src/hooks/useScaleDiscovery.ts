import { useCallback, useEffect, useRef, useState } from 'react';
import { appConfig } from '../config/appConfig';
import { ScaleService } from '../services/scales/ScaleService';
import type { ScaleDescriptor, ScaleError } from '../types/scale';
import { useIsMounted } from './useIsMounted';

export interface ScaleDiscoveryState {
  scales: ScaleDescriptor[];
  isDiscovering: boolean;
  error: ScaleError | null;
  /** True once at least one discovery has finished (drives "No Scales Found"). */
  hasCompleted: boolean;
  /** `true` when results come from the in-app mock scale. */
  isMock: boolean;
  discover: () => Promise<void>;
  stop: () => Promise<void>;
}

/**
 * Discovers StarMgsIO scales (BLE; plus USB on Android). Starts on mount and stops on unmount.
 *
 * @returns Progressive results plus `discover`/`stop`.
 */
export function useScaleDiscovery(options: { autoStart?: boolean } = {}): ScaleDiscoveryState {
  const autoStart = options.autoStart ?? true;
  const isMounted = useIsMounted();
  const [scales, setScales] = useState<ScaleDescriptor[]>([]);
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [error, setError] = useState<ScaleError | null>(null);
  const [hasCompleted, setHasCompleted] = useState(false);
  const runId = useRef(0);

  const discover = useCallback(async () => {
    const run = ++runId.current;
    const isLatest = (): boolean => isMounted() && run === runId.current;
    setScales([]);
    setError(null);
    setIsDiscovering(true);
    const result = await ScaleService.discover({
      timeoutMs: appConfig.scale.discoveryTimeoutMs,
      onFound: scale => {
        if (isLatest()) {
          setScales(current =>
            current.some(existing => existing.id === scale.id) ? current : [...current, scale],
          );
        }
      },
    });
    if (!isLatest()) {
      return;
    }
    if (result.ok) {
      setScales(result.value);
    } else {
      setError(result.error);
    }
    setIsDiscovering(false);
    setHasCompleted(true);
  }, [isMounted]);

  const stop = useCallback(() => ScaleService.stopDiscovery(), []);

  useEffect(() => {
    if (autoStart) {
      discover().catch(() => undefined);
    }
    return () => {
      ScaleService.stopDiscovery().catch(() => undefined);
    };
  }, [autoStart, discover]);

  return {
    scales,
    isDiscovering,
    error,
    hasCompleted,
    isMock: ScaleService.isMock,
    discover,
    stop,
  };
}
