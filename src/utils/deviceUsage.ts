import { strings } from '../i18n/strings';
import type { Station } from '../types/station';
import type { TradeShowItem } from '../types/tradeShow';
import { confirmAlert } from './alerts';
import { findStationForItem } from './stations';

/** Which physical device an item is paired to. */
export type DeviceRef =
  | { kind: 'printer'; identifier: string }
  | { kind: 'scale'; id: string }
  | { kind: 'scanner'; id: string };

function usesDevice(item: TradeShowItem, device: DeviceRef): boolean {
  switch (device.kind) {
    case 'printer':
      return item.printer?.identifier === device.identifier;
    case 'scale':
      return item.scale?.id === device.id;
    case 'scanner':
      return item.scanner?.id === device.id;
  }
}

/**
 * Where else this physical device is already paired ("Station 1 (mC-Print3)" / "mC-Print3 row"),
 * ignoring `itemId` itself; `null` when nowhere else.
 */
export function findOtherDeviceUser(
  items: readonly TradeShowItem[],
  stations: readonly Station[],
  itemId: string,
  device: DeviceRef,
): string | null {
  const other = items.find(item => item.id !== itemId && usesDevice(item, device));
  if (!other) {
    return null;
  }
  const station = findStationForItem(stations, other.id);
  return station
    ? strings.deviceInUse.inStation(station.name, other.name)
    : strings.deviceInUse.row(other.name);
}

/**
 * Warns when the device is already paired elsewhere in the list (only one of them can be connected
 * at a time). Resolves `true` to go ahead (not used elsewhere, or the user chose Pair Anyway).
 */
export async function confirmDeviceNotInUse(
  items: readonly TradeShowItem[],
  stations: readonly Station[],
  itemId: string,
  device: DeviceRef,
): Promise<boolean> {
  const where = findOtherDeviceUser(items, stations, itemId, device);
  if (!where) {
    return true;
  }
  return confirmAlert({
    title: strings.deviceInUse.title,
    message: strings.deviceInUse.message(where),
    confirmLabel: strings.deviceInUse.pairAnyway,
  });
}
