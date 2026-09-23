import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { IDLE_LINK, scaleConnections } from '../services/scales/ScaleConnectionManager';
import type { ScaleDescriptor, ScaleError, ScaleLinkState, ScaleLinkStatus } from '../types/scale';
import { useIsMounted } from './useIsMounted';

/** Live state of one scale connection (re-renders on every reading). */
export function useScaleLink(scaleId: string | null): ScaleLinkState {
  const getSnapshot = useCallback(
    () => (scaleId ? scaleConnections.getLink(scaleId) : IDLE_LINK),
    [scaleId],
  );
  return useSyncExternalStore(scaleConnections.subscribe, getSnapshot, getSnapshot);
}

/** Status of every managed scale (re-renders only when a status changes, not on readings). */
export function useScaleLinkStatuses(): ReadonlyMap<string, ScaleLinkStatus> {
  return useSyncExternalStore(
    scaleConnections.subscribe,
    scaleConnections.getStatuses,
    scaleConnections.getStatuses,
  );
}

export interface ScaleOutputState extends ScaleLinkState {
  isZeroing: boolean;
  /** Zero point adjustment. Resolves with the error (or `null` on success). */
  zero: () => Promise<ScaleError | null>;
  /** Connects again (Connect / Reconnect button). */
  connect: () => Promise<void>;
}

/**
 * Scale Output view-model. The connection itself is held by `ScaleConnectionManager` for the whole
 * Trade Show session, so closing Scale Output does NOT disconnect.
 *
 * @param scale Paired scale, or `null`.
 * @param autoConnect Connect on open when the scale isn't connected yet (true right after pairing,
 *   false after the user tapped Disconnect).
 * @param onConnectRequested Called before a manual connect (lets the caller re-enable auto-connect).
 */
export function useScaleOutput(
  scale: ScaleDescriptor | null,
  autoConnect: boolean,
  onConnectRequested?: () => void,
): ScaleOutputState {
  const isMounted = useIsMounted();
  const link = useScaleLink(scale?.id ?? null);
  const [isZeroing, setIsZeroing] = useState(false);

  useEffect(() => {
    if (scale && autoConnect && scaleConnections.getLink(scale.id).status === 'idle') {
      scaleConnections.connect(scale).catch(() => undefined);
    }
    // Only when the paired scale changes — not on every status change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scale?.id]);

  const connect = useCallback(async () => {
    if (!scale) {
      return;
    }
    onConnectRequested?.();
    await scaleConnections.connect(scale);
  }, [onConnectRequested, scale]);

  const zero = useCallback(async (): Promise<ScaleError | null> => {
    if (!scale) {
      return null;
    }
    setIsZeroing(true);
    const result = await scaleConnections.zero(scale.id);
    if (isMounted()) {
      setIsZeroing(false);
    }
    return result.ok ? null : result.error;
  }, [isMounted, scale]);

  return { ...link, isZeroing, zero, connect };
}
