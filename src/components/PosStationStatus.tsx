import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { strings } from '../i18n/strings';
import { colors, fontSize, fontWeight, radius, sizes, spacing } from '../theme/theme';
import type { PosDeviceLine, PosTone } from '../utils/posStation';
import { AppButton } from './AppButton';

export interface PosStationStatusProps {
  lines: { printer: PosDeviceLine; drawer: PosDeviceLine; scanner: PosDeviceLine };
  isActive: boolean;
  /** No printer yet: the button opens the printer search instead of connecting. */
  hasPrinter: boolean;
  onConnectToggle: () => void;
  onSetUp: () => void;
}

/** The POS station's three devices with a status dot each, and Connect / Disconnect. */
export function PosStationStatus({
  lines,
  isActive,
  hasPrinter,
  onConnectToggle,
  onSetUp,
}: PosStationStatusProps): React.JSX.Element {
  return (
    <View style={styles.card}>
      {[lines.printer, lines.drawer, lines.scanner].map(line => (
        <View
          key={line.label}
          style={styles.line}
          accessible
          accessibilityLabel={`${line.label}: ${line.detail}`}
        >
          <View style={[styles.dot, dotStyles[line.tone]]} />
          <Text style={styles.label} numberOfLines={1}>
            {line.label}
          </Text>
          <Text style={[styles.detail, toneStyles[line.tone]]} numberOfLines={1}>
            {line.detail}
          </Text>
        </View>
      ))}
      <AppButton
        label={
          !hasPrinter
            ? strings.pos.choosePrinter
            : isActive
            ? strings.tradeShow.disconnect
            : strings.tradeShow.connect
        }
        variant={hasPrinter && isActive ? 'danger' : 'primary'}
        onPress={hasPrinter ? onConnectToggle : onSetUp}
        style={styles.button}
      />
    </View>
  );
}

const dotStyles = StyleSheet.create<Record<PosTone, { backgroundColor: string }>>({
  connected: { backgroundColor: colors.success },
  pending: { backgroundColor: colors.warning },
  disconnected: { backgroundColor: colors.danger },
  neutral: { backgroundColor: colors.disabledLight },
});

const toneStyles = StyleSheet.create<Record<PosTone, { color: string }>>({
  connected: { color: colors.successDark },
  pending: { color: colors.textSecondary },
  disconnected: { color: colors.danger },
  neutral: { color: colors.textSecondary },
});

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  dot: { width: sizes.posStatusDot, height: sizes.posStatusDot, borderRadius: radius.pill },
  label: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: fontSize.base,
    fontWeight: fontWeight.medium,
  },
  detail: { fontSize: fontSize.sm },
  button: { marginTop: spacing.xs, alignSelf: 'stretch' },
});
