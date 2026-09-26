import React from 'react';
import { StatusBar } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { RootNavigator } from './navigation/RootNavigator';
import { ScannerProvider } from './providers/ScannerProvider';
import { appStyles } from './theme/appStyles';

/** App root: gesture handler (drag-to-reorder), safe areas, scanner input and navigation. */
export default function App(): React.JSX.Element {
  return (
    <GestureHandlerRootView style={appStyles.fill}>
      <SafeAreaProvider>
        <StatusBar barStyle="light-content" />
        <ScannerProvider>
          <NavigationContainer>
            <RootNavigator />
          </NavigationContainer>
        </ScannerProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
