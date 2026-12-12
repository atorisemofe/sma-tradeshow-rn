import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { CategoryKey } from '../types/catalog';
import type { PosDeviceSlot } from '../types/pos';

/**
 * Route params for the single native stack.
 * The Swift app pushed everything onto one UINavigationController, so one stack mirrors it.
 * (The Catalog tab bar was removed with the Print tab – see Phase 1 decisions.)
 */
export type RootStackParamList = {
  Splash: undefined;
  Home: undefined;
  Catalog: undefined;
  ProductInfo: { productId: string };
  PartNumbers: { productId: string };
  TradeShowMain: undefined;
  TradeShowCategory: undefined;
  TradeShowAddProduct: { category: CategoryKey };
  /** A Trade Show row's printer/drawer (`itemId`), or a POS station device (`posSlot`, v2.5). */
  PrinterSearch: { itemId?: string; posSlot?: PosDeviceSlot };
  DeviceStatus: { itemId: string };
  ScaleSearch: { itemId: string };
  ScaleOutput: { itemId: string };
  /** Pairs a Trade Show scanner row (`itemId`) or the POS station's direct scanner (`forPos`). */
  ScannerPair: { itemId?: string; forPos?: boolean };
  ScannerOutput: { itemId: string };
  /** New station when `stationId` is omitted. */
  StationEditor: { stationId?: string };
  /** POS Shop mode (v2.5). */
  PosShop: undefined;
  PosPay: undefined;
  PosSettings: undefined;
  PosBarcodeSheet: undefined;
};

export type RootStackScreenProps<RouteName extends keyof RootStackParamList> =
  NativeStackScreenProps<RootStackParamList, RouteName>;
