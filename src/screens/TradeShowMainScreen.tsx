import React, { useCallback, useLayoutEffect } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import ReorderableList, { type ReorderableListReorderEvent } from 'react-native-reorderable-list';
import { ActionSheet, type ActionSheetOption } from '../components/ActionSheet';
import { EmptyState } from '../components/EmptyState';
import { HeaderButton } from '../components/HeaderButton';
import { LoadingOverlay } from '../components/LoadingOverlay';
import { TradeShowRow } from '../components/TradeShowRow';
import { useTradeShowActions } from '../hooks/useTradeShowActions';
import { strings } from '../i18n/strings';
import type { RootStackScreenProps } from '../navigation/types';
import type { ReceiptType } from '../types/printer';
import type { TradeShowItem } from '../types/tradeShow';
import { appStyles } from '../theme/appStyles';
import { colors, spacing } from '../theme/theme';
import { getTradeShowRowPresentation } from '../utils/tradeShowRow';

type Props = RootStackScreenProps<'TradeShowMain'>;

const RECEIPT_OPTIONS: readonly ActionSheetOption<ReceiptType>[] = (
  ['retail', 'hospitality', 'label39mm'] as const
).map(receipt => ({ value: receipt, label: strings.receiptSheet.options[receipt] }));

/**
 * Trade Show mode: the list of demo products with connect / test print / status actions.
 * Reorder with the ≡ drag handles, or tap Edit for up/down/remove controls.
 */
export function TradeShowMainScreen({ navigation }: Props): React.JSX.Element {
  const actions = useTradeShowActions();
  const { isEditing, toggleEditing, clearAll, confirmExit, scalesSupported } = actions;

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
          <HeaderButton
            label={isEditing ? strings.common.done : strings.common.edit}
            onPress={toggleEditing}
          />
          <HeaderButton label={strings.tradeShow.clearAllButton} onPress={clearAll} />
          <HeaderButton
            label={strings.tradeShow.addButton}
            accessibilityLabel={strings.tradeShow.addAccessibility}
            prominent
            onPress={() => navigation.navigate('TradeShowCategory')}
          />
        </View>
      ),
    });
  }, [navigation, isEditing, toggleEditing, clearAll, confirmExit]);

  const handleConnectToggle = useCallback(
    (item: TradeShowItem) => {
      if (item.kind === 'scale') {
        const status = item.scale ? actions.scaleStatuses.get(item.scale.id) : undefined;
        if (!item.scale) {
          navigation.navigate('ScaleSearch', { itemId: item.id });
        } else if (status === 'connected' || status === 'connecting' || status === 'reconnecting') {
          actions.disconnectScale(item).catch(() => undefined);
        } else {
          actions.connectScale(item).catch(() => undefined);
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
    ({ from, to }: ReorderableListReorderEvent) => actions.moveItem(from, to),
    [actions],
  );

  const renderItem = useCallback(
    ({ item, index }: { item: TradeShowItem; index: number }) => (
      <TradeShowRow
        item={item}
        presentation={getTradeShowRowPresentation(
          item,
          Platform.OS,
          scalesSupported,
          item.scale ? actions.scaleStatuses.get(item.scale.id) : undefined,
        )}
        isEditing={isEditing}
        isFirst={index === 0}
        isLast={index === actions.items.length - 1}
        onInfo={entry => navigation.navigate('ProductInfo', { productId: entry.productId })}
        onConnectToggle={handleConnectToggle}
        onTestPrint={actions.openReceiptSheet}
        onScaleOutput={entry => navigation.navigate('ScaleOutput', { itemId: entry.id })}
        onOpenDrawer={entry => {
          actions.openDrawer(entry).catch(() => undefined);
        }}
        onDeviceStatus={entry => navigation.navigate('DeviceStatus', { itemId: entry.id })}
        onMoveUp={actions.moveUp}
        onMoveDown={actions.moveDown}
        onRemove={entry => {
          actions.removeItem(entry).catch(() => undefined);
        }}
      />
    ),
    [actions, handleConnectToggle, isEditing, navigation, scalesSupported],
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
      {actions.items.length === 0 ? (
        <EmptyState title={strings.tradeShow.emptyTitle} message={strings.tradeShow.emptyMessage} />
      ) : (
        <ReorderableList
          data={actions.items}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          onReorder={handleReorder}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={Separator}
        />
      )}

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
