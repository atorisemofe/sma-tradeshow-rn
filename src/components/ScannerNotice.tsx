import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, fontWeight, radius, spacing } from '../theme/theme';
import { AppButton } from './AppButton';

export interface ScannerNoticeProps {
  title: string;
  message: string;
  actions: readonly { label: string; onPress: () => void }[];
}

/** Explanation + recovery actions (Bluetooth denied, USB permission denied, …). */
export function ScannerNotice({ title, message, actions }: ScannerNoticeProps): React.JSX.Element {
  return (
    <View style={styles.box} accessibilityRole="alert">
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.message}>{message}</Text>
      <View style={styles.actions}>
        {actions.map(action => (
          <AppButton key={action.label} label={action.label} onPress={action.onPress} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: colors.backgroundGrouped,
    borderRadius: radius.md,
    padding: spacing.lg,
    marginTop: spacing.lg,
  },
  title: { color: colors.textPrimary, fontSize: fontSize.xl, fontWeight: fontWeight.semibold },
  message: { color: colors.textSecondary, fontSize: fontSize.md, marginTop: spacing.xs },
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.md },
});
