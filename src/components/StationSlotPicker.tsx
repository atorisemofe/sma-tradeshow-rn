import React from 'react';
import { Modal, Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import { MODAL_ORIENTATIONS } from '../config/orientation';
import { strings } from '../i18n/strings';
import type { CatalogEntry } from '../types/catalog';
import type { TradeShowItem } from '../types/tradeShow';
import { colors, fontSize, fontWeight, radius, sizes, spacing } from '../theme/theme';
import { getInterfaceLabel } from '../utils/printerModels';
import { ProductImage } from './ProductImage';

type Row =
  | { kind: 'item'; key: string; item: TradeShowItem }
  | { kind: 'product'; key: string; product: CatalogEntry }
  | { kind: 'none'; key: string };

export interface StationSlotPickerProps {
  visible: boolean;
  title: string;
  /** Standalone rows already in the Trade Show list (picking one moves it into the station). */
  listItems: readonly TradeShowItem[];
  /** Catalog products (picking one adds a new product to the station). */
  products: readonly CatalogEntry[];
  /** Optional slots offer "None". */
  allowNone: boolean;
  onPickItem: (item: TradeShowItem) => void;
  onPickProduct: (product: CatalogEntry) => void;
  onPickNone: () => void;
  onCancel: () => void;
}

/**
 * Picks what fills a station slot in one step: a product from the catalog (a new one, just for this
 * station) or a row already in the Trade Show list (moved into the station, keeping its pairing).
 */
export function StationSlotPicker({
  visible,
  title,
  listItems,
  products,
  allowNone,
  onPickItem,
  onPickProduct,
  onPickNone,
  onCancel,
}: StationSlotPickerProps): React.JSX.Element {
  const sections: { title: string; data: Row[] }[] = [];
  if (listItems.length > 0) {
    sections.push({
      title: strings.stations.fromYourList,
      data: listItems.map(item => ({ kind: 'item', key: `item:${item.id}`, item })),
    });
  }
  sections.push({
    title: strings.stations.fromCatalog,
    data: [
      ...products.map(
        (product): Row => ({ kind: 'product', key: `product:${product.id}`, product }),
      ),
      ...(allowNone ? [{ kind: 'none', key: 'none' } as const] : []),
    ],
  });

  const renderRow = ({ item: row }: { item: Row }): React.JSX.Element => {
    if (row.kind === 'none') {
      return (
        <Pressable accessibilityRole="button" onPress={onPickNone} style={styles.row}>
          <View style={styles.image} />
          <Text style={[styles.name, styles.none]}>{strings.stations.none}</Text>
        </Pressable>
      );
    }
    const name = row.kind === 'item' ? row.item.name : row.product.item;
    const image = row.kind === 'item' ? row.item.image : row.product.image;
    const detail =
      row.kind === 'item'
        ? row.item.printer
          ? strings.stations.pairedVia(getInterfaceLabel(row.item.printer.interfaceType))
          : row.item.scanner
          ? strings.stations.pairedScanner
          : strings.tradeShow.notPaired
        : row.product.type;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={name}
        onPress={() => (row.kind === 'item' ? onPickItem(row.item) : onPickProduct(row.product))}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <ProductImage imageKey={image} productName={name} style={styles.image} />
        <View style={styles.text}>
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
          <Text style={styles.detail} numberOfLines={1}>
            {detail}
          </Text>
        </View>
      </Pressable>
    );
  };

  return (
    <Modal
      supportedOrientations={MODAL_ORIENTATIONS}
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole="header">
              {title}
            </Text>
            <Pressable accessibilityRole="button" onPress={onCancel} hitSlop={spacing.sm}>
              <Text style={styles.cancel}>{strings.common.cancel}</Text>
            </Pressable>
          </View>
          <SectionList
            sections={sections}
            keyExtractor={row => row.key}
            renderItem={renderRow}
            renderSectionHeader={({ section }) => (
              <Text style={styles.sectionTitle}>{section.title}</Text>
            )}
            stickySectionHeadersEnabled={false}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.backdrop,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheet: {
    width: sizes.slotPickerWidth,
    maxHeight: '85%',
    backgroundColor: colors.white,
    borderRadius: radius.md,
    paddingBottom: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  title: { color: colors.textPrimary, fontSize: fontSize.title3, fontWeight: fontWeight.semibold },
  cancel: { color: colors.info, fontSize: fontSize.lg },
  sectionTitle: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.bold,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  pressed: { backgroundColor: colors.backgroundGrouped },
  image: { width: sizes.stationLineImage, height: sizes.stationLineImage },
  text: { flex: 1, marginLeft: spacing.md },
  name: { color: colors.textPrimary, fontSize: fontSize.lg, fontWeight: fontWeight.medium },
  none: { marginLeft: spacing.md, color: colors.textSecondary },
  detail: { color: colors.textSecondary, fontSize: fontSize.md, marginTop: spacing.xxs },
});
