import { useSyncExternalStore } from 'react';
import {
  drawerControllerConnections,
  stationConnections,
  IDLE_STATION,
} from '../services/stations/StationConnectionManager';
import { useTradeShowStore } from '../store/tradeShowStore';
import type { ConnectionStatus } from '../types/scanner';
import type { Station, StationLinkState } from '../types/station';
import { findStationForItem, isPrinterScanner, printerScannerStatus } from '../utils/stations';
import { useScannerState } from './useScanner';

/** Held-connection state of every station, keyed by station id. */
export function useStationStates(): ReadonlyMap<string, StationLinkState> {
  return useSyncExternalStore(
    stationConnections.subscribe,
    stationConnections.getStates,
    stationConnections.getStates,
  );
}

/** Held-connection state of every mC-Connect Drawer row, keyed by item id (v2.3). */
export function useDrawerControllerStates(): ReadonlyMap<string, StationLinkState> {
  return useSyncExternalStore(
    drawerControllerConnections.subscribe,
    drawerControllerConnections.getStates,
    drawerControllerConnections.getStates,
  );
}

/** The station an item belongs to (or `undefined`). */
export function useStationForItem(itemId: string): Station | undefined {
  return useTradeShowStore(state => findStationForItem(state.stations, itemId));
}

/**
 * Connection status of a scanner item, wherever its scans come from: the station printer (input
 * device) or its own StarSCAN connection.
 */
export function useScannerItemStatus(itemId: string): {
  status: ConnectionStatus;
  viaPrinter: boolean;
  station: Station | undefined;
  stationState: StationLinkState;
} {
  const item = useTradeShowStore(state => state.items.find(entry => entry.id === itemId));
  const station = useStationForItem(itemId);
  const states = useStationStates();
  const scanner = useScannerState();
  const stationState = (station && states.get(station.id)) ?? IDLE_STATION;
  if (isPrinterScanner(station, itemId)) {
    return { status: printerScannerStatus(stationState), viaPrinter: true, station, stationState };
  }
  const status =
    item?.scanner && scanner.device?.id === item.scanner.id ? scanner.status : 'DISCONNECTED';
  return { status, viaPrinter: false, station, stationState };
}
