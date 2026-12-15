import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { getPosProductImage } from '../assets/images';
import type { PosCategory, PosProduct } from '../types/pos';
import { colors, fontSize, fontWeight, radius, sizes, spacing } from '../theme/theme';
import { productInitials } from '../utils/pos';

export interface PosProductTileProps {
  product: PosProduct;
  price: string;
  onPress: (product: PosProduct) => void;
}

/** A product on the POS Shop grid: illustration (or lettered tile), name and price. Tap adds one. */
export function PosProductTile({
  product,
  price,
  onPress,
}: PosProductTileProps): React.JSX.Element {
  const image = product.image ? getPosProductImage(product.image) : undefined;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${product.name}, ${price}`}
      onPress={() => onPress(product)}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
    >
      {image ? (
        <Image source={image} style={styles.image} resizeMode="contain" />
      ) : (
        <View style={[styles.image, styles.placeholder, placeholderStyles[product.category]]}>
          <Text style={styles.initials}>{productInitials(product.name)}</Text>
        </View>
      )}
      <Text style={styles.name} numberOfLines={2}>
        {product.name}
      </Text>
      <Text style={styles.price}>{price}</Text>
    </Pressable>
  );
}

const placeholderStyles = StyleSheet.create<Record<PosCategory, { backgroundColor: string }>>({
  drinks: { backgroundColor: colors.posDrinks },
  snacks: { backgroundColor: colors.posSnacks },
  retail: { backgroundColor: colors.posRetail },
});

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    margin: spacing.xs,
    padding: spacing.sm,
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: radius.md,
  },
  pressed: { opacity: 0.7 },
  image: { width: sizes.posTileImage, height: sizes.posTileImage },
  placeholder: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.md },
  initials: { color: colors.white, fontSize: fontSize.title1, fontWeight: fontWeight.bold },
  name: {
    marginTop: spacing.xs,
    color: colors.textPrimary,
    fontSize: fontSize.base,
    fontWeight: fontWeight.semibold,
    textAlign: 'center',
  },
  price: { marginTop: spacing.xxs, color: colors.textSecondary, fontSize: fontSize.base },
});
