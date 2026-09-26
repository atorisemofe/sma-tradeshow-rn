import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { strings } from '../i18n/strings';
import type { CatalogEntry } from '../types/catalog';
import { colors, fontSize, fontWeight, radius, sizes, spacing } from '../theme/theme';
import { AppButton } from './AppButton';
import { ProductImage } from './ProductImage';

export interface AddProductRowProps {
  product: CatalogEntry;
  /** How many rows of this product the Trade Show list already has. */
  count: number;
  onAdd: (product: CatalogEntry) => void;
}

/**
 * Row on the Add Products screen (ProductAddTableViewCell). Each tap adds another row of the
 * product (v2.2: a product can be in the list several times); rows are removed from the list itself.
 */
export function AddProductRow({ product, count, onAdd }: AddProductRowProps): React.JSX.Element {
  return (
    <View style={styles.row}>
      <ProductImage imageKey={product.image} productName={product.item} style={styles.image} />
      <View style={styles.text}>
        <Text style={styles.name} numberOfLines={2}>
          {product.item}
        </Text>
        <Text style={styles.type}>{product.type}</Text>
      </View>
      {count > 0 ? (
        <Text style={styles.count} accessibilityLiveRegion="polite">
          {strings.addProduct.inList(count)}
        </Text>
      ) : null}
      <AppButton
        label={strings.addProduct.add}
        pill
        onPress={() => onAdd(product)}
        style={styles.button}
        accessibilityLabel={`${strings.addProduct.add} ${product.item}`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  image: { width: sizes.addProductImage, height: sizes.addProductImage },
  text: { flex: 1, marginHorizontal: spacing.xl },
  name: { color: colors.black, fontSize: fontSize.title1, fontWeight: fontWeight.semibold },
  type: { color: colors.textSecondary, fontSize: fontSize.md, marginTop: spacing.xxs },
  count: {
    color: colors.successDark,
    fontSize: fontSize.lg,
    fontWeight: fontWeight.semibold,
    marginRight: spacing.lg,
  },
  button: { width: sizes.addButtonWidth, height: sizes.addButtonHeight, marginRight: spacing.lg },
});
