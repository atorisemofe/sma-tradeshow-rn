import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { StatusTone } from '../utils/statusRows';
import { colors, fontSize, fontWeight, spacing } from '../theme/theme';

export interface StatusRowProps {
  label: string;
  value: string;
  tone: StatusTone;
}

/** Label/value row on Device Status (DeviceStatusTableViewCell). */
export function StatusRow({ label, value, tone }: StatusRowProps): React.JSX.Element {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.value, toneStyles[tone]]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  label: { color: colors.textPrimary, fontSize: fontSize.md, fontWeight: fontWeight.medium },
  value: { fontSize: fontSize.md, fontWeight: fontWeight.medium },
});

/** Value colours per tone (Swift: systemBlue = ok/info, systemYellow = near end, systemRed = problem). */
const toneStyles = StyleSheet.create<Record<StatusTone, { color: string }>>({
  good: { color: colors.info },
  warning: { color: colors.warning },
  bad: { color: colors.danger },
  neutral: { color: colors.info },
});
