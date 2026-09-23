import React, { useMemo } from 'react';
import { Image, Pressable, StyleSheet, Text, type ImageSourcePropType } from 'react-native';
import { colors, fontSize, fontWeight, radius, sizes, spacing } from '../theme/theme';

export interface CategoryTileProps {
  label: string;
  icon: ImageSourcePropType;
  width: number;
  onPress: () => void;
}

/** Trade-show category tile: icon + label on a white card (ProductSelectionViewCell). */
export function CategoryTile({
  label,
  icon,
  width,
  onPress,
}: CategoryTileProps): React.JSX.Element {
  const widthStyle = useMemo(() => StyleSheet.create({ width: { width } }).width, [width]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, widthStyle, pressed && styles.pressed]}
    >
      <Image source={icon} style={styles.icon} resizeMode="contain" />
      <Text style={styles.label} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    backgroundColor: colors.white,
    borderRadius: radius.md,
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  pressed: { opacity: 0.85 },
  icon: { width: sizes.categoryTileImage, height: sizes.categoryTileImage, maxWidth: '100%' },
  label: {
    color: colors.black,
    fontSize: fontSize.title1,
    fontWeight: fontWeight.semibold,
    marginTop: spacing.xxs,
  },
});
