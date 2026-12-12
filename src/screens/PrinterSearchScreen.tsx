import React, { useLayoutEffect } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { HeaderButton } from '../components/HeaderButton';
import { appConfig } from '../config/appConfig';
import { LoadingOverlay } from '../components/LoadingOverlay';
import { PrinterListItem } from '../components/PrinterListItem';
import { useDiscoveryOutcomeAlert } from '../hooks/useDiscoveryOutcomeAlert';
import { usePrinterConnectionFlow } from '../hooks/usePrinterConnectionFlow';
import { usePosDeviceFlow } from '../hooks/usePosDeviceFlow';
import { usePrinterDiscovery } from '../hooks/usePrinterDiscovery';
import { strings } from '../i18n/strings';
import type { RootStackScreenProps } from '../navigation/types';
import { appStyles } from '../theme/appStyles';
import { colors, fontSize, fontWeight, spacing } from '../theme/theme';

type Props = RootStackScreenProps<'PrinterSearch'>;

/**
 * Discovers printers on all interfaces (cash drawers: USB only) and connects the chosen one to a trade-show product
 * (SearchViewController) or to the POS station (printer / mC-Connect Drawer). Discovery starts automatically; results appear as they are found.
 */
export function PrinterSearchScreen({ navigation, route }: Props): React.JSX.Element {
  const { posSlot } = route.params;
  const tradeShowFlow = usePrinterConnectionFlow(route.params.itemId ?? '');
  const posFlow = usePosDeviceFlow(posSlot);
  const tradeShowItem = tradeShowFlow.item;
  // POS Settings searches for the POS printer / mC-Connect Drawer (v2.5); otherwise a Trade Show row.
  const { selectPrinter, isConnecting } = posSlot ? posFlow : tradeShowFlow;
  // Cash drawer rows (CD5) are only reachable over USB, so skip the slower LAN/Bluetooth search.
  const discovery = usePrinterDiscovery({
    interfaces:
      tradeShowItem?.kind === 'cashDrawer'
        ? appConfig.printer.drawerDiscoveryInterfaces
        : appConfig.printer.discoveryInterfaces,
  });
  const { discover, isDiscovering, printers } = discovery;

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <HeaderButton
          label={strings.common.retry}
          disabled={isDiscovering}
          onPress={() => discover()}
        />
      ),
    });
  }, [navigation, discover, isDiscovering]);

  useDiscoveryOutcomeAlert(discovery);

  return (
    <View style={appStyles.whiteScreen}>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          {strings.printerSearch.title}
        </Text>
        {isDiscovering ? (
          <View style={styles.discovering} accessibilityLiveRegion="polite">
            <ActivityIndicator color={colors.starBlue} />
            <Text style={styles.discoveringLabel}>{strings.printerSearch.discovering}</Text>
          </View>
        ) : null}
      </View>
      <FlatList
        data={printers}
        keyExtractor={printer => `${printer.interfaceType}:${printer.identifier}`}
        renderItem={({ item }) => (
          <PrinterListItem
            printer={item}
            onPress={async printer => {
              if (await selectPrinter(printer)) {
                navigation.goBack();
              }
            }}
          />
        )}
        contentContainerStyle={styles.list}
      />
      <LoadingOverlay visible={isConnecting} label={strings.printerSearch.connecting} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.xxl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xs,
  },
  title: { color: colors.textTertiary, fontSize: fontSize.title3, fontWeight: fontWeight.bold },
  discovering: { flexDirection: 'row', alignItems: 'center', marginLeft: spacing.lg },
  discoveringLabel: { marginLeft: spacing.xs, color: colors.textSecondary, fontSize: fontSize.lg },
  list: { paddingHorizontal: spacing.xxl, paddingBottom: spacing.lg },
});
