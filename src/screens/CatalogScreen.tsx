import React, { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Dropdown, type DropdownOption } from '../components/Dropdown';
import { EmptyState } from '../components/EmptyState';
import { HeaderButton } from '../components/HeaderButton';
import { ProductCard } from '../components/ProductCard';
import { CATEGORY_ORDER, getProductsByCategory, searchProducts } from '../data/catalog';
import { useGridItemWidth } from '../hooks/useGridItemWidth';
import { strings } from '../i18n/strings';
import type { RootStackScreenProps } from '../navigation/types';
import type { CatalogEntry, CategoryKey } from '../types/catalog';
import { colors, fontSize, fontWeight, radius, sizes, spacing } from '../theme/theme';

type Props = RootStackScreenProps<'Catalog'>;

const GRID_PADDING = spacing.xxl;
const GRID_GAP = spacing.md;

const CATEGORY_OPTIONS: readonly DropdownOption<CategoryKey>[] = CATEGORY_ORDER.map(category => ({
  value: category,
  label: strings.catalog.categoryMenu[category],
}));

/**
 * Product catalog: category dropdown + product grid (Swift `ViewController`, "Products" tab), plus a
 * typed search box (name, tagline, part number, model).
 */
export function CatalogScreen({ navigation }: Props): React.JSX.Element {
  const [category, setCategory] = useState<CategoryKey>('printers');
  const [query, setQuery] = useState('');
  const isSearching = query.trim().length > 0;
  const products = useMemo(
    () => (isSearching ? searchProducts(query) : getProductsByCategory(category)),
    [category, isSearching, query],
  );
  const { columns, itemWidth } = useGridItemWidth(GRID_PADDING, GRID_GAP);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerLeft: () => (
        <HeaderButton label={strings.common.exit} onPress={() => navigation.goBack()} />
      ),
    });
  }, [navigation]);

  const openProduct = useCallback(
    (product: CatalogEntry) => navigation.navigate('ProductInfo', { productId: product.id }),
    [navigation],
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          {isSearching
            ? strings.catalog.searchResults(products.length)
            : strings.catalog.categoryHeader[category]}
        </Text>
        <View style={styles.search}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={strings.catalog.searchPlaceholder}
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel={strings.catalog.searchLabel}
            style={styles.searchInput}
          />
          {isSearching ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={strings.catalog.clearSearch}
              onPress={() => setQuery('')}
              hitSlop={spacing.xs}
            >
              <Text style={styles.clear}>{strings.catalog.clearSearch}</Text>
            </Pressable>
          ) : null}
        </View>
        <Dropdown
          value={category}
          options={CATEGORY_OPTIONS}
          onChange={setCategory}
          accessibilityLabel={strings.catalog.selectCategory}
        />
      </View>
      <FlatList
        key={`grid-${columns}`}
        data={products}
        numColumns={columns}
        keyExtractor={product => product.id}
        renderItem={({ item }) => (
          <ProductCard product={item} width={itemWidth} onPress={openProduct} />
        )}
        columnWrapperStyle={styles.gridRow}
        contentContainerStyle={styles.grid}
        ListEmptyComponent={
          <EmptyState title={isSearching ? strings.catalog.noResults : strings.catalog.empty} />
        }
        keyboardShouldPersistTaps="handled"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.starBlue },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: GRID_PADDING,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xs,
  },
  title: { color: colors.white, fontSize: fontSize.title1, fontWeight: fontWeight.semibold },
  search: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: sizes.scannerFieldWidth,
    marginHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    borderWidth: 2,
    borderColor: colors.white,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    fontSize: fontSize.lg,
    color: colors.textPrimary,
    backgroundColor: colors.white,
  },
  clear: { color: colors.white, fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  grid: { paddingHorizontal: GRID_PADDING, paddingVertical: spacing.lg, gap: spacing.sm },
  gridRow: { gap: GRID_GAP },
});
