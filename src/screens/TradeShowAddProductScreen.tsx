import React, { useLayoutEffect, useMemo } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { AddProductRow } from '../components/AddProductRow';
import { HeaderButton } from '../components/HeaderButton';
import { getProductsByCategory } from '../data/catalog';
import { strings } from '../i18n/strings';
import type { RootStackScreenProps } from '../navigation/types';
import { useTradeShowStore } from '../store/tradeShowStore';
import { appStyles } from '../theme/appStyles';
import { spacing } from '../theme/theme';

type Props = RootStackScreenProps<'TradeShowAddProduct'>;

/**
 * Adds products of one category to the trade-show list (TradeShowAddProductViewController).
 * Each Add creates another row (v2.2); rows are removed on the Trade Show list (Edit → Remove).
 * Changes apply immediately, as in the Swift app; Done returns to the Trade Show list.
 */
export function TradeShowAddProductScreen({ navigation, route }: Props): React.JSX.Element {
  const { category } = route.params;
  const products = useMemo(() => getProductsByCategory(category), [category]);
  const items = useTradeShowStore(state => state.items);
  const addProduct = useTradeShowStore(state => state.addProduct);
  const counts = useMemo(() => {
    const byProduct = new Map<string, number>();
    items.forEach(item => byProduct.set(item.productId, (byProduct.get(item.productId) ?? 0) + 1));
    return byProduct;
  }, [items]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <HeaderButton
          label={strings.common.done}
          onPress={() => navigation.popTo('TradeShowMain')}
        />
      ),
    });
  }, [navigation]);

  return (
    <View style={appStyles.brandScreen}>
      <Text style={appStyles.brandTitle} accessibilityRole="header">
        {strings.tradeShow.categoryTile[category]}
      </Text>
      <FlatList
        data={products}
        keyExtractor={product => product.id}
        renderItem={({ item }) => (
          <AddProductRow
            product={item}
            count={counts.get(item.id) ?? 0}
            onAdd={product => {
              addProduct(product);
            }}
          />
        )}
        ItemSeparatorComponent={Separator}
        contentContainerStyle={styles.list}
      />
    </View>
  );
}

function Separator(): React.JSX.Element {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: spacing.xxl, paddingBottom: spacing.lg },
  separator: { height: spacing.sm },
});
