import { useMemo } from 'react';
import { printerService } from '../services/printer/PrinterService';
import { getAppVersionLabel } from '../utils/version';

export interface AppVersions {
  /** "<version>.<build>" of the app binary. */
  app: string;
  /** Bundled react-native-star-io10 version (replaces "StarIO Library Version"). */
  sdk: string;
}

/** Version strings shown on the Home screen. */
export function useAppVersions(): AppVersions {
  return useMemo(() => ({ app: getAppVersionLabel(), sdk: printerService.getSdkVersion() }), []);
}
