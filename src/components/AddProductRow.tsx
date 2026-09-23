import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { strings } from '../i18n/strings';
import type { CatalogEntry } from '../types/catalog';
import { colors, fontSize, fontWeight, radius, sizes, spacing } from '../theme/theme';
import { AppButton } from './AppButton';
import { ProductImage } from './ProductImage';

export interface AddProductRowProps {
  product: CatalogEntry;
  added: boolean;
  onToggle: (product: CatalogEntry) => void;
}

/** Row on the Add Products screen with an Add/Remove toggle (ProductAddTableViewCell). */
export function AddProductRow({ product, added, onToggle }: AddProductRowProps): React.JSX.Element {
  return (
    <View style={styles.row}>
      <ProductImage imageKey={product.image} productName={product.item} style={styles.image} />
      <View style={styles.text}>
        <Text style={styles.name} numberOfLines={2}>
          {product.item}
        </Text>
        <Text style={styles.type}>{product.type}</Text>
      </View>
      <AppButton
        label={added ? strings.addProduct.remove : strings.addProduct.add}
        variant={added ? 'danger' : 'primary'}
        pill
        onPress={() => onToggle(product)}
        style={styles.button}
        accessibilityLabel={`${added ? strings.addProduct.remove : strings.addProduct.add} ${
          product.item
        }`}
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
  button: { width: sizes.addButtonWidth, height: sizes.addButtonHeight, marginRight: spacing.lg },
});
