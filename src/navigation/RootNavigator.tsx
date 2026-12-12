import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { strings } from '../i18n/strings';
import { CatalogScreen } from '../screens/CatalogScreen';
import { DeviceStatusScreen } from '../screens/DeviceStatusScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { PartNumbersScreen } from '../screens/PartNumbersScreen';
import { PosBarcodeSheetScreen } from '../screens/PosBarcodeSheetScreen';
import { PosPayScreen } from '../screens/PosPayScreen';
import { PosSettingsScreen } from '../screens/PosSettingsScreen';
import { PosShopScreen } from '../screens/PosShopScreen';
import { PrinterSearchScreen } from '../screens/PrinterSearchScreen';
import { ProductInfoScreen } from '../screens/ProductInfoScreen';
import { ScaleOutputScreen } from '../screens/ScaleOutputScreen';
import { ScaleSearchScreen } from '../screens/ScaleSearchScreen';
import { ScannerOutputScreen } from '../screens/ScannerOutputScreen';
import { ScannerPairScreen } from '../screens/ScannerPairScreen';
import { SplashScreen } from '../screens/SplashScreen';
import { StationEditorScreen } from '../screens/StationEditorScreen';
import { TradeShowAddProductScreen } from '../screens/TradeShowAddProductScreen';
import { TradeShowCategoryScreen } from '../screens/TradeShowCategoryScreen';
import { TradeShowMainScreen } from '../screens/TradeShowMainScreen';
import { colors } from '../theme/theme';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

/** App navigation: one native stack, matching the Swift app's single navigation controller. */
export function RootNavigator(): React.JSX.Element {
  return (
    <Stack.Navigator
      initialRouteName="Splash"
      screenOptions={{
        headerTintColor: colors.info,
        headerStyle: { backgroundColor: colors.white },
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: colors.starBlue },
      }}
    >
      <Stack.Screen
        name="Splash"
        component={SplashScreen}
        options={{ headerShown: false, animation: 'none' }}
      />
      <Stack.Screen
        name="Home"
        component={HomeScreen}
        options={{ headerShown: false, animation: 'fade' }}
      />
      <Stack.Screen
        name="Catalog"
        component={CatalogScreen}
        options={{ title: strings.catalog.title }}
      />
      <Stack.Screen name="ProductInfo" component={ProductInfoScreen} options={{ title: '' }} />
      <Stack.Screen
        name="PartNumbers"
        component={PartNumbersScreen}
        options={{ presentation: 'fullScreenModal', headerShown: false }}
      />
      <Stack.Screen
        name="TradeShowMain"
        component={TradeShowMainScreen}
        options={{ title: strings.tradeShow.title }}
      />
      <Stack.Screen
        name="TradeShowCategory"
        component={TradeShowCategoryScreen}
        options={{ title: strings.tradeShow.categoryTitle }}
      />
      <Stack.Screen
        name="TradeShowAddProduct"
        component={TradeShowAddProductScreen}
        options={{ title: '' }}
      />
      <Stack.Screen
        name="PrinterSearch"
        component={PrinterSearchScreen}
        options={{ title: '', contentStyle: { backgroundColor: colors.background } }}
      />
      <Stack.Screen
        name="DeviceStatus"
        component={DeviceStatusScreen}
        options={{ title: '', contentStyle: { backgroundColor: colors.background } }}
      />
      <Stack.Screen
        name="ScaleSearch"
        component={ScaleSearchScreen}
        options={{ title: strings.scaleSearch.title }}
      />
      <Stack.Screen
        name="ScaleOutput"
        component={ScaleOutputScreen}
        options={{ title: strings.scaleOutput.title }}
      />
      <Stack.Screen
        name="ScannerPair"
        component={ScannerPairScreen}
        options={{ title: strings.scannerPair.title }}
      />
      <Stack.Screen
        name="ScannerOutput"
        component={ScannerOutputScreen}
        options={{ title: strings.scannerOutput.title }}
      />
      <Stack.Screen
        name="StationEditor"
        component={StationEditorScreen}
        options={{ title: strings.stations.newTitle }}
      />
      <Stack.Screen
        name="PosShop"
        component={PosShopScreen}
        options={{ title: strings.pos.title, contentStyle: { backgroundColor: colors.gray6 } }}
      />
      <Stack.Screen
        name="PosPay"
        component={PosPayScreen}
        options={{ title: strings.pos.payTitle, presentation: 'modal' }}
      />
      <Stack.Screen
        name="PosSettings"
        component={PosSettingsScreen}
        options={{ title: strings.pos.settingsTitle }}
      />
      <Stack.Screen
        name="PosBarcodeSheet"
        component={PosBarcodeSheetScreen}
        options={{ title: strings.pos.barcodeSheetTitle }}
      />
    </Stack.Navigator>
  );
}
