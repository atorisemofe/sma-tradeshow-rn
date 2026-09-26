import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { strings } from '../i18n/strings';
import type { ScannerDevice } from '../types/scanner';
import { colors, fontSize, fontWeight, spacing } from '../theme/theme';

export interface ScannerDeviceListItemProps {
  device: ScannerDevice;
  onPress: (device: ScannerDevice) => void;
}

/** One scanner found by discovery (USB list on Android, mock list). */
export function ScannerDeviceListItem({
  device,
  onPress,
}: ScannerDeviceListItemProps): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={device.name}
      onPress={() => onPress(device)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Text style={styles.name}>{device.name}</Text>
      <Text style={styles.detail}>
        {`${strings.scannerPair.connectionTypes[device.connectionType]}: ${device.id}`}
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
