import React, { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { Dropdown, type DropdownOption } from '../components/Dropdown';
import { EmptyState } from '../components/EmptyState';
import { HeaderButton } from '../components/HeaderButton';
import { ProductCard } from '../components/ProductCard';
import { CATEGORY_ORDER, getProductsByCategory } from '../data/catalog';
import { useGridItemWidth } from '../hooks/useGridItemWidth';
import { strings } from '../i18n/strings';
import type { RootStackScreenProps } from '../navigation/types';
import type { CatalogEntry, CategoryKey } from '../types/catalog';
import { colors, fontSize, fontWeight, spacing } from '../theme/theme';

type Props = RootStackScreenProps<'Catalog'>;

const GRID_PADDING = spacing.xxl;
const GRID_GAP = spacing.md;

const CATEGORY_OPTIONS: readonly DropdownOption<CategoryKey>[] = CATEGORY_ORDER.map(category => ({
  value: category,
  label: strings.catalog.categoryMenu[category],
}));

/** Product catalog: category dropdown + product grid (Swift `ViewController`, "Products" tab). */
export function CatalogScreen({ navigation }: Props): React.JSX.Element {
  const [category, setCategory] = useState<CategoryKey>('printers');
  const products = useMemo(() => getProductsByCategory(category), [category]);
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
          {strings.catalog.categoryHeader[category]}
        </Text>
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
        ListEmptyComponent={<EmptyState title={strings.catalog.empty} />}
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
  grid: { paddingHorizontal: GRID_PADDING, paddingVertical: spacing.lg, gap: spacing.sm },
  gridRow: { gap: GRID_GAP },
});
