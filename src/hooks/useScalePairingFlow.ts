import { useCallback, useEffect, useRef } from 'react';
import { strings } from '../i18n/strings';
import { selectItem, useTradeShowStore } from '../store/tradeShowStore';
import type { ScaleDescriptor } from '../types/scale';
import type { TradeShowItem } from '../types/tradeShow';
import { confirmAlert, showInfoAlert } from '../utils/alerts';
import { confirmDeviceNotInUse } from '../utils/deviceUsage';
import { getScaleErrorMessage, scaleMatchesCatalogItem } from '../utils/scale';
import type { ScaleDiscoveryState } from './useScaleDiscovery';

export interface ScalePairingFlow {
  item: TradeShowItem | undefined;
  /**
   * Confirm → check the scale family matches the product → save it on the item.
   * @returns `true` when the scale was paired (the caller then opens Scale Output).
   */
  selectScale: (scale: ScaleDescriptor) => Promise<boolean>;
}

/** Pairs a discovered scale with a trade-show scale product. */
export function useScalePairingFlow(itemId: string): ScalePairingFlow {
  const item = useTradeShowStore(selectItem(itemId));
  const assignScale = useTradeShowStore(state => state.assignScale);

  const selectScale = useCallback(
    async (scale: ScaleDescriptor): Promise<boolean> => {
      if (!item) {
        return false;
      }
      const confirmed = await confirmAlert({
        title: strings.printerSearch.confirmTitle,
        message: strings.scaleSearch.confirmMessage(scale.name),
        confirmLabel: strings.common.ok,
      });
      if (!confirmed) {
        return false;
      }
      if (!scaleMatchesCatalogItem(scale, item.name)) {
        showInfoAlert(strings.scaleSearch.mismatchTitle, strings.scaleSearch.mismatchMessage);
        return false;
      }
      const { items, stations } = useTradeShowStore.getState();
      if (!(await confirmDeviceNotInUse(items, stations, item.id, { kind: 'scale', id: scale.id }))) {
        return false;
      }
      assignScale(item.id, scale);
      return true;
    },
    [assignScale, item],
  );

  return { item, selectScale };
}

/** One alert per finished scale search: the error, or "No Scales Found". */
export function useScaleDiscoveryOutcomeAlert(
  discovery: Pick<ScaleDiscoveryState, 'isDiscovering' | 'hasCompleted' | 'error' | 'scales'>,
): void {
  const { isDiscovering, hasCompleted, error, scales } = discovery;
  const reported = useRef(false);

  useEffect(() => {
    if (isDiscovering) {
      reported.current = false;
      return;
    }
    if (!hasCompleted || reported.current) {
      return;
    }
    reported.current = true;
    if (error) {
      showInfoAlert(strings.alerts.discoveryFailedTitle, getScaleErrorMessage(error));
    } else if (scales.length === 0) {
      showInfoAlert(strings.scaleSearch.noScalesTitle, strings.scaleSearch.noScalesMessage);
    }
  }, [isDiscovering, hasCompleted, error, scales.length]);
}
