import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, sizes, spacing } from '../theme/theme';
import { code128Modules } from '../utils/code128';

export interface BarcodeViewProps {
  value: string;
  /** Width of one module in points (bars are whole multiples of it). */
  moduleWidth?: number;
  height?: number;
}

/**
 * Code 128 barcode drawn with plain views (no SVG dependency), with its digits underneath.
 * Used on the POS barcode sheet so products can be scanned off the screen.
 */
export function BarcodeView({
  value,
  moduleWidth = sizes.posBarcodeModule,
  height = sizes.posBarcodeHeight,
}: BarcodeViewProps): React.JSX.Element {
  const modules = useMemo(() => code128Modules(value), [value]);
  return (
    <View style={styles.container} accessible accessibilityLabel={value}>
      <View style={[styles.bars, { height }]}>
        {modules.map((width, index) => (
          <View
            // Bars never reorder, so the position is a stable key.
            key={index}
            style={[{ width: width * moduleWidth }, index % 2 === 0 ? styles.bar : styles.space]}
          />
        ))}
      </View>
      <Text style={styles.digits}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // Quiet zone: white margin of at least 10 modules on each side.
  container: {
    alignItems: 'center',
    backgroundColor: colors.white,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
  },
  bars: { flexDirection: 'row' },
  bar: { height: '100%', backgroundColor: colors.black },
  space: { height: '100%', backgroundColor: colors.white },
  digits: { marginTop: spacing.xxs, color: colors.textPrimary, fontSize: fontSize.base },
});
