import { useIsFocused } from '@react-navigation/native';
import React, { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { HeaderButton } from '../components/HeaderButton';
import { LoadingOverlay } from '../components/LoadingOverlay';
import { PosCartPanel } from '../components/PosCartPanel';
import { PosProductTile } from '../components/PosProductTile';
import { POS_CATEGORIES, POS_PRODUCTS, searchPosProducts } from '../data/posProducts';
import { useGridColumns } from '../hooks/useGridColumns';
import { usePosSession, usePosStation, useScanToCart } from '../hooks/usePos';
import { strings } from '../i18n/strings';
import type { RootStackScreenProps } from '../navigation/types';
import { usePosStore } from '../store/posStore';
import { appStyles } from '../theme/appStyles';
import { colors, fontSize, fontWeight, radius, sizes, spacing } from '../theme/theme';
import type { PosCategory, PosProduct } from '../types/pos';
import { confirmAlert, showInfoAlert } from '../utils/alerts';
import { computeTotals, formatMoney, saleLines } from '../utils/pos';

type Props = RootStackScreenProps<'PosShop'>;

type CategoryFilter = PosCategory | 'all';

/**
 * POS Shop (v2.5): a demo retail register. Products on the left (sections + search), the current
 * sale on the right (station status lives in POS Settings). Scans from the POS scanner add items while this screen is in front. Pay opens
 * checkout; No Sale opens the drawer; Reprint prints the last receipt again.
 */
export function PosShopScreen({ navigation }: Props): React.JSX.Element {
  usePosSession();
  const isFocused = useIsFocused();
  const cart = usePosStore(state => state.cart);
  const settings = usePosStore(state => state.settings);
  const lastSale = usePosStore(state => state.lastSale);
  const addProduct = usePosStore(state => state.addProduct);
  const setQuantity = usePosStore(state => state.setQuantity);
  const clearCart = usePosStore(state => state.clearCart);
  const station = usePosStation();
  const columns = useGridColumns(3, 2);
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [query, setQuery] = useState('');

  useScanToCart(isFocused, code =>
    showInfoAlert(strings.pos.itemNotFoundTitle, strings.pos.itemNotFound(code)),
  );

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <View style={appStyles.headerActions}>
          <HeaderButton
            label={strings.pos.barcodes}
            onPress={() => navigation.navigate('PosBarcodeSheet')}
          />
          <HeaderButton
            label={strings.pos.settings}
            onPress={() => navigation.navigate('PosSettings')}
          />
        </View>
      ),
    });
  }, [navigation]);

  const money = useCallback(
    (cents: number) => formatMoney(cents, settings.currencySymbol),
    [settings.currencySymbol],
  );
  const lines = useMemo(() => saleLines(cart, POS_PRODUCTS), [cart]);
  const totals = useMemo(
    () => computeTotals(lines, settings.taxRatePercent),
    [lines, settings.taxRatePercent],
  );
  const products = useMemo(() => {
    const found = searchPosProducts(query);
    return category === 'all' ? found : found.filter(product => product.category === category);
  }, [category, query]);

  const onAdd = useCallback((product: PosProduct) => addProduct(product.id), [addProduct]);

  const voidSale = async (): Promise<void> => {
    const confirmed = await confirmAlert({
      title: strings.pos.voidTitle,
      message: strings.pos.voidMessage,
      confirmLabel: strings.pos.void,
      destructive: true,
    });
    if (confirmed) {
      clearCart();
    }
  };

  const reprint = async (): Promise<void> => {
    if (!lastSale) {
      showInfoAlert(strings.pos.reprint, strings.pos.nothingToReprint);
      return;
    }
    const error = await station.printReceipt(lastSale, { reprint: true });
    if (error) {
      showInfoAlert(strings.alerts.printFailedTitle, error);
    }
  };

  const filters: CategoryFilter[] = ['all', ...POS_CATEGORIES];

  return (
    <View style={styles.container}>
      <View style={styles.products}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={strings.pos.searchPlaceholder}
          placeholderTextColor={colors.textMuted}
          style={styles.search}
          autoCorrect={false}
          clearButtonMode="while-editing"
          accessibilityLabel={strings.pos.searchPlaceholder}
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chipsScroll}
          contentContainerStyle={styles.chips}
        >
          {filters.map(filter => (
            <Pressable
              key={filter}
              accessibilityRole="tab"
              accessibilityState={{ selected: category === filter }}
              onPress={() => setCategory(filter)}
              style={[styles.chip, category === filter && styles.chipSelected]}
            >
              <Text style={[styles.chipLabel, category === filter && styles.chipLabelSelected]}>
                {strings.pos.categories[filter]}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
        <FlatList
          key={`grid-${columns}`}
          data={products}
          numColumns={columns}
          keyExtractor={product => product.id}
          renderItem={({ item }) => (
            <PosProductTile product={item} price={money(item.priceCents)} onPress={onAdd} />
          )}
          ListEmptyComponent={<Text style={styles.noResults}>{strings.pos.noResults}</Text>}
          contentContainerStyle={styles.grid}
          keyboardShouldPersistTaps="handled"
        />
      </View>

      <View style={styles.side}>
        <PosCartPanel
          lines={lines}
          totals={totals}
          taxLabel={strings.pos.tax(`${Number(settings.taxRatePercent.toFixed(3))}%`)}
          money={money}
          onChangeQuantity={setQuantity}
          onPay={() => navigation.navigate('PosPay')}
          onVoid={() => {
            voidSale().catch(() => undefined);
          }}
          onNoSale={() => {
            station.openDrawer().catch(() => undefined);
          }}
          onReprint={() => {
            reprint().catch(() => undefined);
          }}
          canReprint={lastSale !== null}
          isBusy={station.isPrinting}
        />
      </View>
      <LoadingOverlay visible={station.isPrinting} label={strings.pos.printing} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: colors.backgroundGrouped,
    padding: spacing.md,
    gap: spacing.md,
  },
  products: { flex: 1 },
  search: {
    backgroundColor: colors.white,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: fontSize.lg,
    color: colors.textPrimary,
  },
  // flexShrink 0: a long product grid must not squeeze the chip row (clipped labels).
  chipsScroll: { flexGrow: 0, flexShrink: 0, marginTop: spacing.sm },
  chips: { gap: spacing.xs, paddingBottom: spacing.xs },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
  },
  chipSelected: { backgroundColor: colors.starBlue },
  chipLabel: { color: colors.textPrimary, fontSize: fontSize.base, fontWeight: fontWeight.medium },
  chipLabelSelected: { color: colors.white },
  grid: { paddingBottom: spacing.lg },
  noResults: {
    marginTop: spacing.xl,
    color: colors.textSecondary,
    fontSize: fontSize.lg,
    textAlign: 'center',
  },
  side: { width: sizes.posCartWidth },
});
