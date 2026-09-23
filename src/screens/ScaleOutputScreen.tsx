import React, { useCallback } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { AppButton } from '../components/AppButton';
import { EmptyState } from '../components/EmptyState';
import { StatusRow } from '../components/StatusRow';
import { useScaleOutput } from '../hooks/useScaleOutput';
import { strings } from '../i18n/strings';
import type { RootStackScreenProps } from '../navigation/types';
import { selectItem, useTradeShowStore } from '../store/tradeShowStore';
import type { ScaleLinkStatus } from '../types/scale';
import { appStyles } from '../theme/appStyles';
import { colors, fontSize, fontWeight, sizes, spacing } from '../theme/theme';
import { showInfoAlert } from '../utils/alerts';
import {
  comparatorTone,
  formatWeight,
  getScaleErrorMessage,
  getUnitLabel,
  scaleStatusTone,
} from '../utils/scale';

type Props = RootStackScreenProps<'ScaleOutput'>;

const CONNECTION_LABELS: Record<ScaleLinkStatus, string> = {
  idle: strings.scaleOutput.disconnected,
  connecting: strings.scaleOutput.connecting,
  connected: strings.scaleOutput.connected,
  reconnecting: strings.scaleOutput.reconnecting,
  disconnected: strings.scaleOutput.disconnected,
  failed: strings.scaleOutput.failed,
};

/**
 * Live weight from a paired scale (Swift ScaleOutputViewController). The connection is held for the
 * Trade Show session: closing this screen keeps the scale connected (Disconnect is on the row).
 */
export function ScaleOutputScreen({ route }: Props): React.JSX.Element {
  const item = useTradeShowStore(selectItem(route.params.itemId));
  const scale = item?.scale ?? null;
  const setScaleAutoConnect = useTradeShowStore(state => state.setScaleAutoConnect);
  const itemId = route.params.itemId;
  const enableAutoConnect = useCallback(
    () => setScaleAutoConnect(itemId, true),
    [itemId, setScaleAutoConnect],
  );
  const output = useScaleOutput(scale, item?.scaleAutoConnect ?? false, enableAutoConnect);
  const { reading, status: connection, error } = output;

  if (!item || !scale) {
    return (
      <View style={appStyles.whiteScreen}>
        <EmptyState title={strings.scaleOutput.title} message={strings.scaleErrors.UNKNOWN_SCALE} />
      </View>
    );
  }

  const canConnect =
    connection === 'failed' || connection === 'disconnected' || connection === 'idle';
  const isBusy = connection === 'connecting' || connection === 'reconnecting';

  return (
    <View style={[appStyles.whiteScreen, styles.container]}>
      <Text style={styles.product}>{item.name}</Text>
      <Text style={styles.scaleName}>{scale.name}</Text>
      <Text
        style={[styles.connection, connectionStyles[connection]]}
        accessibilityLiveRegion="polite"
      >
        {CONNECTION_LABELS[connection]}
      </Text>
      {error ? <Text style={styles.error}>{getScaleErrorMessage(error)}</Text> : null}

      <View style={styles.weightBox} accessibilityLiveRegion="polite">
        {isBusy && !reading ? (
          <ActivityIndicator color={colors.starBlue} size="large" />
        ) : reading ? (
          <View style={styles.weightRow}>
            <Text style={styles.weight} adjustsFontSizeToFit numberOfLines={1}>
              {formatWeight(reading)}
            </Text>
            <Text style={styles.unit}>{getUnitLabel(reading.unit)}</Text>
          </View>
        ) : (
          <Text style={styles.waiting}>{strings.scaleOutput.waiting}</Text>
        )}
      </View>

      {reading ? (
        <View style={styles.table}>
          <StatusRow
            label={strings.scaleOutput.status}
            value={strings.scaleOutput.statusValues[reading.status]}
            tone={scaleStatusTone(reading.status)}
          />
          <StatusRow
            label={strings.scaleOutput.dataType}
            value={strings.scaleOutput.dataTypeValues[reading.dataType]}
            tone="neutral"
          />
          {reading.comparator ? (
            <StatusRow
              label={strings.scaleOutput.comparator}
              value={strings.scaleOutput.comparatorValues[reading.comparator]}
              tone={comparatorTone(reading.comparator)}
            />
          ) : null}
        </View>
      ) : null}

      <View style={styles.buttons}>
        {canConnect ? (
          <AppButton
            label={
              connection === 'idle' ? strings.tradeShow.connect : strings.scaleOutput.reconnect
            }
            onPress={() => {
              output.connect().catch(() => undefined);
            }}
            style={styles.button}
          />
        ) : (
          <AppButton
            label={output.isZeroing ? strings.scaleOutput.zeroing : strings.scaleOutput.zero}
            disabled={connection !== 'connected' || output.isZeroing}
            onPress={async () => {
              const zeroError = await output.zero();
              if (zeroError) {
                showInfoAlert(strings.scaleOutput.zeroFailedTitle, getScaleErrorMessage(zeroError));
              }
            }}
            style={styles.button}
          />
        )}
      </View>
    </View>
  );
}

const connectionStyles = StyleSheet.create<Record<ScaleLinkStatus, { color: string }>>({
  idle: { color: colors.danger },
  connecting: { color: colors.textSecondary },
  reconnecting: { color: colors.textSecondary },
  connected: { color: colors.success },
  disconnected: { color: colors.danger },
  failed: { color: colors.danger },
});

const styles = StyleSheet.create({
  container: { paddingHorizontal: spacing.xxxl, paddingTop: spacing.lg },
  product: {
    color: colors.textSecondary,
    fontSize: fontSize.title1,
    fontWeight: fontWeight.semibold,
  },
  scaleName: {
    color: colors.textPrimary,
    fontSize: fontSize.title3,
    fontWeight: fontWeight.medium,
    marginTop: spacing.sm,
  },
  connection: { fontSize: fontSize.xl, fontWeight: fontWeight.semibold, marginTop: spacing.xs },
  error: { color: colors.textSecondary, fontSize: fontSize.md, marginTop: spacing.xs },
  weightBox: {
    minHeight: fontSize.weight * 1.6,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xl,
    borderRadius: spacing.sm,
    backgroundColor: colors.backgroundGrouped,
  },
  weightRow: { flexDirection: 'row', alignItems: 'baseline', paddingHorizontal: spacing.xl },
  weight: {
    color: colors.textPrimary,
    fontSize: fontSize.weight,
    fontWeight: fontWeight.bold,
    fontVariant: ['tabular-nums'],
  },
  unit: {
    color: colors.textSecondary,
    fontSize: fontSize.display,
    fontWeight: fontWeight.medium,
    marginLeft: spacing.sm,
  },
  waiting: { color: colors.textSecondary, fontSize: fontSize.xl },
  table: { marginTop: spacing.xl },
  buttons: { flexDirection: 'row', justifyContent: 'center', paddingVertical: spacing.xl },
  button: { width: sizes.deviceStatusButtonWidth },
});
