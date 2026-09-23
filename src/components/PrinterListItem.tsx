import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { strings } from '../i18n/strings';
import type { PrinterDescriptor } from '../types/printer';
import { getInterfaceLabel, getModelDisplayName } from '../utils/printerModels';
import { colors, fontSize, fontWeight, spacing } from '../theme/theme';

export interface PrinterListItemProps {
  printer: PrinterDescriptor;
  onPress: (printer: PrinterDescriptor) => void;
}

/** One discovered printer: model, interface + identifier, MAC (SearchPortTableViewCell). */
export function PrinterListItem({ printer, onPress }: PrinterListItemProps): React.JSX.Element {
  const model = getModelDisplayName(printer.model);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={model}
      onPress={() => onPress(printer)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Text style={styles.model}>{model}</Text>
      <Text style={styles.detail}>
        {strings.printerSearch.interfaceLine(
          getInterfaceLabel(printer.interfaceType),
          printer.identifier,
        )}
      </Text>
      {printer.macAddress ? (
        <Text style={styles.detail}>{strings.tradeShow.mac(printer.macAddress)}</Text>
      ) : null}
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
  model: {
    color: colors.textPrimary,
    fontSize: fontSize.title2 - 4,
    fontWeight: fontWeight.medium,
  },
  detail: { color: colors.textTertiary, fontSize: fontSize.xl, marginTop: spacing.xxs },
});
