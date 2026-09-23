import React from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { iconImages } from '../assets/images';
import { CategoryTile } from '../components/CategoryTile';
import { CATEGORY_ORDER } from '../data/catalog';
import { useGridItemWidth } from '../hooks/useGridItemWidth';
import { strings } from '../i18n/strings';
import type { RootStackScreenProps } from '../navigation/types';
import { appStyles } from '../theme/appStyles';
import { spacing } from '../theme/theme';

type Props = RootStackScreenProps<'TradeShowCategory'>;

const GRID_PADDING = spacing.xxl;
const GRID_GAP = spacing.lg;

/** Pick a product category to add from (TradeShowProductSelectionViewController). */
export function TradeShowCategoryScreen({ navigation }: Props): React.JSX.Element {
  const { columns, itemWidth } = useGridItemWidth(GRID_PADDING, GRID_GAP);

  return (
    <View style={appStyles.brandScreen}>
      <Text style={appStyles.brandTitle} accessibilityRole="header">
        {strings.tradeShow.categoryHeader}
      </Text>
      <FlatList
        key={`categories-${columns}`}
        data={CATEGORY_ORDER}
        numColumns={columns}
        keyExtractor={category => category}
        renderItem={({ item: category }) => (
          <CategoryTile
            label={strings.tradeShow.categoryTile[category]}
            icon={iconImages[category]}
            width={itemWidth}
            onPress={() => navigation.navigate('TradeShowAddProduct', { category })}
          />
        )}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.grid}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { paddingHorizontal: GRID_PADDING, paddingBottom: spacing.lg, gap: GRID_GAP },
  row: { gap: GRID_GAP },
});
