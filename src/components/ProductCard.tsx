import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import type { CatalogEntry } from '../types/catalog';
import { colors, fontSize, fontWeight, radius, spacing } from '../theme/theme';
import { ProductImage } from './ProductImage';

export interface ProductCardProps {
  product: CatalogEntry;
  width: number;
  onPress: (product: CatalogEntry) => void;
}

/** Catalog grid cell: name, type and photo on a rounded white card (ProductsCollectionViewCell). */
export function ProductCard({ product, width, onPress }: ProductCardProps): React.JSX.Element {
  // Size depends on the grid column width, so it is created per width (still via StyleSheet.create).
  const sizeStyle = useMemo(
    () => StyleSheet.create({ size: { width, height: width * 1.2 } }).size,
    [width],
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${product.item}, ${product.type}`}
      onPress={() => onPress(product)}
      style={({ pressed }) => [styles.card, sizeStyle, pressed && styles.pressed]}
    >
      <Text style={styles.name} numberOfLines={2}>
        {product.item}
      </Text>
      <Text style={styles.type} numberOfLines={1}>
        {product.type}
      </Text>
      <ProductImage imageKey={product.image} productName={product.item} style={styles.image} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.md,
    padding: spacing.lg,
    overflow: 'hidden',
  },
  pressed: { opacity: 0.85 },
  name: { color: colors.black, fontSize: fontSize.largeTitle, fontWeight: fontWeight.semibold },
  type: { color: colors.textSecondary, fontSize: fontSize.md, marginTop: spacing.xxs },
  image: { flex: 1, width: '100%', marginTop: spacing.sm },
});
