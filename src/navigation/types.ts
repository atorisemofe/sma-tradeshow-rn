import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { CategoryKey } from '../types/catalog';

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
  PrinterSearch: { itemId: string };
  DeviceStatus: { itemId: string };
  ScaleSearch: { itemId: string };
  ScaleOutput: { itemId: string };
  ScannerPair: { itemId: string };
  ScannerOutput: { itemId: string };
  /** New station when `stationId` is omitted. */
  StationEditor: { stationId?: string };
};

export type RootStackScreenProps<RouteName extends keyof RootStackParamList> =
  NativeStackScreenProps<RootStackParamList, RouteName>;
