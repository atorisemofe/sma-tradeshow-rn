import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { strings } from '../i18n/strings';
import type { ScaleDescriptor } from '../types/scale';
import { colors, fontSize, fontWeight, spacing } from '../theme/theme';

export interface ScaleListItemProps {
  scale: ScaleDescriptor;
  onPress: (scale: ScaleDescriptor) => void;
}

/** One discovered scale: name, family, interface + identifier. */
export function ScaleListItem({ scale, onPress }: ScaleListItemProps): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={scale.name}
      onPress={() => onPress(scale)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Text style={styles.name}>{scale.name}</Text>
      <Text style={styles.detail}>{strings.scaleSearch.types[scale.scaleType]}</Text>
      <Text style={styles.detail}>
        {strings.scaleSearch.interfaceLine(
          strings.scaleSearch.interfaces[scale.interfaceType],
          scale.id,
        )}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
    backgroundColor: colors.background,
  },
  pressed: { backgroundColor: colors.gray6 },
  name: { color: colors.textPrimary, fontSize: fontSize.xxl, fontWeight: fontWeight.medium },
  detail: { color: colors.textTertiary, fontSize: fontSize.xl, marginTop: spacing.xxs },
});
