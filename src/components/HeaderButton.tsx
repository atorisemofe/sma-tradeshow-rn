import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, fontSize, spacing } from '../theme/theme';

export interface HeaderButtonProps {
  label: string;
  onPress: () => void;
  accessibilityLabel?: string;
  disabled?: boolean;
  /** Larger glyph-style label (e.g. "+"). */
  prominent?: boolean;
}

/** Text button for navigation headers (UIBarButtonItem equivalent). */
export function HeaderButton({
  label,
  onPress,
  accessibilityLabel,
  disabled = false,
  prominent = false,
}: HeaderButtonProps): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={spacing.xs}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <Text style={[styles.label, prominent && styles.prominent, disabled && styles.disabled]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { paddingHorizontal: spacing.xs, paddingVertical: spacing.xxs },
  pressed: { opacity: 0.6 },
  label: { color: colors.info, fontSize: fontSize.md },
  prominent: { fontSize: fontSize.title2, lineHeight: fontSize.title2 + 2 },
  disabled: { color: colors.disabled },
});
