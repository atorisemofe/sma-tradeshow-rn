import { useEffect, useRef } from 'react';
import { strings } from '../i18n/strings';
import { showInfoAlert } from '../utils/alerts';
import { getPrinterErrorMessage } from '../utils/printerErrors';
import type { PrinterDiscoveryState } from './usePrinterDiscovery';

/**
 * Shows one alert per finished discovery run: the error when discovery failed, or
 * "No Devices Found" when nothing was discovered (SearchViewController behaviour).
 */
export function useDiscoveryOutcomeAlert(
  discovery: Pick<PrinterDiscoveryState, 'isDiscovering' | 'hasCompleted' | 'error' | 'printers'>,
): void {
  const { isDiscovering, hasCompleted, error, printers } = discovery;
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
      showInfoAlert(strings.alerts.discoveryFailedTitle, getPrinterErrorMessage(error));
    } else if (printers.length === 0) {
      showInfoAlert(strings.printerSearch.noDevicesTitle, strings.printerSearch.noDevicesMessage);
    }
  }, [isDiscovering, hasCompleted, error, printers.length]);
}
