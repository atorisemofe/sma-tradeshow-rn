import React, { useRef } from 'react';
import { ScrollView, type ScrollViewInstance, StyleSheet, Text, View } from 'react-native';
import { AppButton } from '../components/AppButton';
import { EmptyState } from '../components/EmptyState';
import { useScanLog } from '../hooks/useScanner';
import { useScannerItemStatus } from '../hooks/useStations';
import { strings } from '../i18n/strings';
import type { RootStackScreenProps } from '../navigation/types';
import { selectItem, useTradeShowStore } from '../store/tradeShowStore';
import { appStyles } from '../theme/appStyles';
import { colors, fontSize, fontWeight, radius, spacing } from '../theme/theme';
import type { ConnectionStatus } from '../types/scanner';

type Props = RootStackScreenProps<'ScannerOutput'>;

const STATUS_LABELS: Record<ConnectionStatus, string> = {
  DISCONNECTED: strings.scannerOutput.disconnected,
  SCANNING: strings.scannerOutput.connecting,
  CONNECTING: strings.scannerOutput.connecting,
  CONNECTED: strings.scannerOutput.connected,
  ERROR: strings.scannerOutput.disconnected,
};

/**
 * Live scanner output, like the Swift app: one text box where every scan lands on its own line, no
 * tapping needed (and no on-screen keyboard). The connection is held for the session — closing this
 * screen doesn't disconnect. Works for a scanner's own connection and for a scanner plugged into a
 * station printer.
 */
export function ScannerOutputScreen({ route }: Props): React.JSX.Element {
  const item = useTradeShowStore(selectItem(route.params.itemId));
  const printers = useTradeShowStore(state => state.items);
  const { status, viaPrinter, station, stationState } = useScannerItemStatus(route.params.itemId);
  const log = useScanLog();
  const scrollRef = useRef<ScrollViewInstance | null>(null);

  if (!item || (!item.scanner && !viaPrinter)) {
    return (
      <View style={appStyles.whiteScreen}>
        <EmptyState
          title={strings.scannerOutput.title}
          message={strings.scannerErrors.USB_DEVICE_NOT_FOUND}
        />
      </View>
    );
  }

  const printerName = printers.find(entry => entry.id === station?.printerItemId)?.name ?? '';
  const deviceName = viaPrinter
    ? strings.scannerOutput.viaPrinter(printerName)
    : item.scanner?.name ?? '';
  const notPlugged =
    viaPrinter &&
    stationState.status === 'connected' &&
    stationState.inputDeviceConnected === false;

  return (
    <View style={[appStyles.whiteScreen, styles.container]}>
      <Text style={styles.product}>{item.name}</Text>
      <Text style={styles.deviceName}>{deviceName}</Text>
      <Text style={[styles.status, statusStyles[status]]} accessibilityLiveRegion="polite">
        {notPlugged ? strings.scannerOutput.plugIntoPrinter : STATUS_LABELS[status]}
      </Text>

      <View style={styles.logHeader}>
        <Text style={styles.logTitle}>
          {log.lines.length > 0
            ? `${strings.scannerOutput.scans} · ${strings.scannerOutput.scanCount(
                log.lines.length,
              )}`
            : strings.scannerOutput.scans}
        </Text>
        <AppButton
          label={strings.scannerOutput.clear}
          variant="neutral"
          onPress={log.clear}
          disabled={log.lines.length === 0}
        />
      </View>
      <ScrollView
        ref={scrollRef}
        style={styles.logBox}
        contentContainerStyle={styles.logContent}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
        accessibilityLabel={strings.scannerOutput.scans}
      >
        {log.lines.length > 0 ? (
          <Text style={styles.logText} selectable>
            {log.lines.join('\n')}
          </Text>
        ) : (
          <Text style={styles.empty}>{strings.scannerOutput.empty}</Text>
        )}
      </ScrollView>
    </View>
  );
}

const statusStyles = StyleSheet.create<Record<ConnectionStatus, { color: string }>>({
  DISCONNECTED: { color: colors.danger },
  SCANNING: { color: colors.textSecondary },
  CONNECTING: { color: colors.textSecondary },
  CONNECTED: { color: colors.success },
  ERROR: { color: colors.danger },
});

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: spacing.xxxl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  product: {
    color: colors.textSecondary,
    fontSize: fontSize.title1,
    fontWeight: fontWeight.semibold,
  },
  deviceName: {
    color: colors.textPrimary,
    fontSize: fontSize.title3,
    fontWeight: fontWeight.medium,
    marginTop: spacing.sm,
  },
  status: { fontSize: fontSize.xl, fontWeight: fontWeight.semibold, marginTop: spacing.xs },
  logHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xl,
    marginBottom: spacing.xs,
  },
  logTitle: { color: colors.textTertiary, fontSize: fontSize.xl, fontWeight: fontWeight.bold },
  logBox: {
    flex: 1,
    borderWidth: 2,
    borderColor: colors.separator,
    borderRadius: radius.sm,
    backgroundColor: colors.white,
  },
  logContent: { padding: spacing.md },
  logText: { color: colors.textPrimary, fontSize: fontSize.xl, lineHeight: fontSize.xl * 1.5 },
  empty: { color: colors.textSecondary, fontSize: fontSize.md },
});
