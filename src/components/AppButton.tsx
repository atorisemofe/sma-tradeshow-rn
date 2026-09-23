import React from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  type ImageSourcePropType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { colors, fontSize, fontWeight, radius, spacing, sizes } from '../theme/theme';

export type AppButtonVariant = 'primary' | 'danger' | 'neutral' | 'light';

export interface AppButtonProps {
  label: string;
  onPress: () => void;
  variant?: AppButtonVariant;
  disabled?: boolean;
  /** Shows a spinner instead of the label. */
  loading?: boolean;
  icon?: ImageSourcePropType;
  /** Pill-shaped (fully rounded) button, as used on the Add Products screen. */
  pill?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  testID?: string;
}

/** Standard button used across the app (Swift UIButton styles: star-blue, red, gray). */
export function AppButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  icon,
  pill = false,
  style,
  accessibilityLabel,
  testID,
}: AppButtonProps): React.JSX.Element {
  const isInactive = disabled || loading;
  const isDark = variant === 'neutral' || variant === 'light';
  const textStyle = isDark ? styles.textDark : styles.textLight;
  const iconTint = isDark ? styles.iconDark : styles.iconLight;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isInactive, busy: loading }}
      disabled={isInactive}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.base,
        styles[variant],
        pill && styles.pill,
        pressed && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={isDark ? colors.starBlue : colors.white} />
      ) : (
        <>
          {icon ? (
            <Image source={icon} style={[styles.icon, iconTint]} resizeMode="contain" />
          ) : null}
          <Text style={[styles.label, textStyle]} numberOfLines={1}>
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: sizes.actionButtonHeight,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: { backgroundColor: colors.starBlue },
  danger: { backgroundColor: colors.danger },
  neutral: { backgroundColor: colors.gray6 },
  light: { backgroundColor: colors.white },
  pill: { borderRadius: radius.pill },
  pressed: { opacity: 0.8 },
  disabled: { backgroundColor: colors.disabled, opacity: 0.3 },
  label: { fontSize: fontSize.md, fontWeight: fontWeight.medium },
  textLight: { color: colors.white },
  textDark: { color: colors.textSecondary },
  iconLight: { tintColor: colors.white },
  iconDark: { tintColor: colors.textSecondary },
  icon: { width: sizes.buttonIcon, height: sizes.buttonIcon, marginRight: spacing.xs },
});
