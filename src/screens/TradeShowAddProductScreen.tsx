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
 * Add/remove products of one category to the trade-show list (TradeShowAddProductViewController).
 * Changes apply immediately, as in the Swift app; Done returns to the Trade Show list.
 */
export function TradeShowAddProductScreen({ navigation, route }: Props): React.JSX.Element {
  const { category } = route.params;
  const products = useMemo(() => getProductsByCategory(category), [category]);
  const items = useTradeShowStore(state => state.items);
  const toggleProduct = useTradeShowStore(state => state.toggleProduct);
  const addedIds = useMemo(() => new Set(items.map(item => item.id)), [items]);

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
          <AddProductRow product={item} added={addedIds.has(item.id)} onToggle={toggleProduct} />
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
