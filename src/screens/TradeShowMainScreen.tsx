import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import ReorderableList, { type ReorderableListReorderEvent } from 'react-native-reorderable-list';
import { ActionSheet, type ActionSheetOption } from '../components/ActionSheet';
import { EmptyState } from '../components/EmptyState';
import { HeaderButton } from '../components/HeaderButton';
import { LoadingOverlay } from '../components/LoadingOverlay';
import { StationCard } from '../components/StationCard';
import { SwipeableEntry } from '../components/SwipeableEntry';
import { TradeShowRow } from '../components/TradeShowRow';
import { useTradeShowActions } from '../hooks/useTradeShowActions';
import { strings } from '../i18n/strings';
import type { RootStackScreenProps } from '../navigation/types';
import type { ReceiptType } from '../types/printer';
import type { Station, TradeShowEntry } from '../types/station';
import type { TradeShowItem } from '../types/tradeShow';
import { appStyles } from '../theme/appStyles';
import { colors, spacing } from '../theme/theme';
import { getStationCardPresentation } from '../utils/stationCard';
import { getTradeShowRowPresentation } from '../utils/tradeShowRow';
import { IDLE_STATION } from '../services/stations/StationConnectionManager';

type Props = RootStackScreenProps<'TradeShowMain'>;

type AddChoice = 'product' | 'station';

const ADD_OPTIONS: readonly ActionSheetOption<AddChoice>[] = [
  { value: 'product', label: strings.stations.addProduct },
  { value: 'station', label: strings.stations.newStation },
];

const RECEIPT_OPTIONS: readonly ActionSheetOption<ReceiptType>[] = (
  ['retail', 'hospitality', 'label39mm'] as const
).map(receipt => ({ value: receipt, label: strings.receiptSheet.options[receipt] }));

/**
 * Trade Show mode: the list of demo products with connect / test print / status actions, and
 * stations (printer + cash drawer + scanner connected together).
 * Reorder with the ≡ drag handles. Swipe right-to-left for Delete, left-to-right for Edit (stations).
 */
export function TradeShowMainScreen({ navigation }: Props): React.JSX.Element {
  const actions = useTradeShowActions();
  const { clearAll, confirmExit, scalesSupported } = actions;
  const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);
  // Only one swiped entry is open at a time.
  const openSwipe = useRef<SwipeableMethods | null>(null);
  const handleSwipeOpen = useCallback((methods: SwipeableMethods) => {
    if (openSwipe.current && openSwipe.current !== methods) {
      openSwipe.current.close();
    }
    openSwipe.current = methods;
  }, []);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerLeft: () => (
        <HeaderButton
          label={strings.common.exit}
          onPress={async () => {
            if (await confirmExit()) {
              navigation.goBack();
            }
          }}
        />
      ),
      headerRight: () => (
        <View style={appStyles.headerActions}>
          <HeaderButton label={strings.tradeShow.clearAllButton} onPress={clearAll} />
          <HeaderButton
            label={strings.tradeShow.addButton}
            accessibilityLabel={strings.tradeShow.addAccessibility}
            prominent
            onPress={() => setIsAddMenuOpen(true)}
          />
        </View>
      ),
    });
  }, [navigation, clearAll, confirmExit]);

  const handleConnectToggle = useCallback(
    (item: TradeShowItem) => {
      if (item.kind === 'scanner') {
        const status = actions.scannerStatusFor(item);
        if (!item.scanner) {
          navigation.navigate('ScannerPair', { itemId: item.id });
        } else if (status === 'CONNECTED' || status === 'CONNECTING') {
          actions.disconnectScanner(item).catch(() => undefined);
        } else {
          actions.connectScanner(item).catch(() => undefined);
        }
      } else if (item.kind === 'scale') {
        const status = item.scale ? actions.scaleStatuses.get(item.scale.id) : undefined;
        if (!item.scale) {
          navigation.navigate('ScaleSearch', { itemId: item.id });
        } else if (status === 'connected' || status === 'connecting' || status === 'reconnecting') {
          actions.disconnectScale(item).catch(() => undefined);
        } else {
          actions.connectScale(item).catch(() => undefined);
        }
      } else if (item.kind === 'drawerController') {
        const status = actions.drawerControllerStates.get(item.id)?.status ?? 'idle';
        if (status === 'connected' || status === 'connecting' || status === 'reconnecting') {
          actions.disconnectDrawerController(item).catch(() => undefined);
        } else {
          actions
            .connectDrawerController(item)
            .then(outcome => {
              if (outcome === 'needsPairing') {
                navigation.navigate('PrinterSearch', { itemId: item.id });
              }
            })
            .catch(() => undefined);
        }
      } else if (item.printer) {
        actions.disconnect(item).catch(() => undefined);
      } else {
        navigation.navigate('PrinterSearch', { itemId: item.id });
      }
    },
    [actions, navigation],
  );

  const handleReorder = useCallback(
    ({ from, to }: ReorderableListReorderEvent) => actions.moveEntry(from, to),
    [actions],
  );

  const handleStationConnect = useCallback(
    (station: Station) => {
      const state = actions.stationStates.get(station.id) ?? IDLE_STATION;
      const active =
        state.status === 'connected' ||
        state.status === 'connecting' ||
        state.status === 'reconnecting';
      if (active) {
        actions.disconnectStation(station).catch(() => undefined);
        return;
      }
      actions
        .connectStation(station)
        .then(outcome => {
          if (outcome === 'needsPrinter') {
            navigation.navigate('PrinterSearch', { itemId: station.printerItemId });
          }
        })
        .catch(() => undefined);
    },
    [actions, navigation],
  );

  const renderStation = useCallback(
    (station: Station) => {
      const scannerItem = actions.items.find(entry => entry.id === station.scannerItemId);
      const edit = (): void => navigation.navigate('StationEditor', { stationId: station.id });
      return (
        <SwipeableEntry
          accessibilityName={station.name}
          onWillOpen={handleSwipeOpen}
          onEdit={edit}
          onDelete={() => {
            actions.deleteStation(station).catch(() => undefined);
          }}
        >
          <StationCard
            station={station}
            presentation={getStationCardPresentation(
              station,
              actions.items,
              actions.stationStates.get(station.id) ?? IDLE_STATION,
              scannerItem ? actions.scannerStatusFor(scannerItem) : 'DISCONNECTED',
              Platform.OS,
            )}
            onConnectToggle={handleStationConnect}
            onEdit={edit}
            onInfo={entry => navigation.navigate('ProductInfo', { productId: entry.productId })}
            // Same as Connect: pairs the printer, then the station connects automatically.
            onPairPrinter={() => handleStationConnect(station)}
            onTestPrint={actions.openReceiptSheet}
            onDeviceStatus={entry => navigation.navigate('DeviceStatus', { itemId: entry.id })}
            onOpenDrawer={(entry, channel) => {
              actions.openStationDrawer(entry, channel).catch(() => undefined);
            }}
            onPairScanner={entry => navigation.navigate('ScannerPair', { itemId: entry.id })}
            onScannerOutput={entry => navigation.navigate('ScannerOutput', { itemId: entry.id })}
          />
        </SwipeableEntry>
      );
    },
    [actions, handleStationConnect, handleSwipeOpen, navigation],
  );

  const renderRow = useCallback(
    (item: TradeShowItem): React.JSX.Element => (
      <SwipeableEntry
        accessibilityName={item.name}
        onWillOpen={handleSwipeOpen}
        onDelete={() => {
          actions.removeItem(item).catch(() => undefined);
        }}
      >
        <TradeShowRow
          item={item}
          presentation={getTradeShowRowPresentation(
            item,
            Platform.OS,
            scalesSupported,
            item.scale ? actions.scaleStatuses.get(item.scale.id) : undefined,
            actions.scannerStatusFor(item),
            actions.drawerControllerStates.get(item.id),
          )}
          onInfo={entry => navigation.navigate('ProductInfo', { productId: entry.productId })}
          onConnectToggle={handleConnectToggle}
          onTestPrint={actions.openReceiptSheet}
          onScaleOutput={entry => navigation.navigate('ScaleOutput', { itemId: entry.id })}
          onScannerOutput={entry => navigation.navigate('ScannerOutput', { itemId: entry.id })}
          onOpenDrawer={(entry, channel) => {
            actions.openDrawer(entry, channel).catch(() => undefined);
          }}
          onDeviceStatus={entry => navigation.navigate('DeviceStatus', { itemId: entry.id })}
        />
      </SwipeableEntry>
    ),
    [actions, handleConnectToggle, handleSwipeOpen, navigation, scalesSupported],
  );

  const renderItem = useCallback(
    ({ item: entry }: { item: TradeShowEntry }) => {
      if (entry.kind === 'station') {
        const station = actions.stations.find(candidate => candidate.id === entry.stationId);
        return station ? renderStation(station) : null;
      }
      const item = actions.items.find(candidate => candidate.id === entry.itemId);
      return item ? renderRow(item) : null;
    },
    [actions, renderRow, renderStation],
  );

  if (!actions.hasHydrated) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.white} size="large" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {actions.entries.length === 0 ? (
        <EmptyState title={strings.tradeShow.emptyTitle} message={strings.tradeShow.emptyMessage} />
      ) : (
        <ReorderableList
          data={actions.entries}
          keyExtractor={entry => entry.key}
          renderItem={renderItem}
          onReorder={handleReorder}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={Separator}
        />
      )}

      <ActionSheet
        visible={isAddMenuOpen}
        title={strings.stations.addMenuTitle}
        options={ADD_OPTIONS}
        onSelect={choice => {
          setIsAddMenuOpen(false);
          if (choice === 'station') {
            navigation.navigate('StationEditor', {});
          } else {
            navigation.navigate('TradeShowCategory');
          }
        }}
        onCancel={() => setIsAddMenuOpen(false)}
      />
      <ActionSheet
        visible={actions.receiptSheetItem !== null}
        title={strings.receiptSheet.title}
        options={RECEIPT_OPTIONS}
        onSelect={receipt => {
          actions.printReceipt(receipt).catch(() => undefined);
        }}
        onCancel={actions.closeReceiptSheet}
      />
      <LoadingOverlay visible={actions.isPrinting} label={strings.tradeShow.printing} />
      <LoadingOverlay visible={actions.isOpeningDrawer} label={strings.tradeShow.openingDrawer} />
    </View>
  );
}

function Separator(): React.JSX.Element {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.starBlue },
  centered: {
    flex: 1,
    backgroundColor: colors.starBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: { paddingHorizontal: spacing.xxl, paddingVertical: spacing.lg },
  separator: { height: spacing.md },
});
