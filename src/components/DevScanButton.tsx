import React, { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { appConfig } from '../config/appConfig';
import { ScannerService } from '../services/scanners/ScannerService';
import { colors, fontSize, fontWeight, radius, shadows, spacing } from '../theme/theme';

/**
 * __DEV__ only: floating button that fires a mock scan (a Star part number, so Catalog search finds
 * it). Long-press toggles a simulated connection loss / reconnect when the mock scanner is active.
 */
export function DevScanButton(): React.JSX.Element {
  const [lost, setLost] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Fire a mock scan (development)"
      onPress={() => ScannerService.simulateScan(appConfig.scanner.devScanSample)}
      onLongPress={() => {
        const mock = ScannerService.mockAdapter;
        if (!mock) {
          return;
        }
        if (lost) {
          mock.simulateReconnect();
        } else {
          mock.simulateConnectionLoss();
        }
        setLost(!lost);
      }}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <Text style={styles.label}>{lost ? 'SCAN·LOST' : 'SCAN'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    left: spacing.lg,
    bottom: spacing.xl,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.warning,
    ...shadows.card,
  },
  pressed: { opacity: 0.6 },
  label: { color: colors.black, fontSize: fontSize.xs, fontWeight: fontWeight.bold },
});
