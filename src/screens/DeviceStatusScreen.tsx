import React from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { AppButton } from '../components/AppButton';
import { StatusRow } from '../components/StatusRow';
import { useDeviceStatus } from '../hooks/useDeviceStatus';
import { strings } from '../i18n/strings';
import type { RootStackScreenProps } from '../navigation/types';
import { appStyles } from '../theme/appStyles';
import { colors, fontSize, fontWeight, sizes, spacing } from '../theme/theme';
import type { PrinterConnectionState } from '../hooks/usePrinterStatus';

type Props = RootStackScreenProps<'DeviceStatus'>;

const CONNECTION_LABELS: Record<PrinterConnectionState, string> = {
  checking: strings.deviceStatus.checking,
  online: strings.deviceStatus.online,
  offline: strings.deviceStatus.offline,
};

/** Live printer status (refreshes every 5 s) plus external device / drawer triggers. */
export function DeviceStatusScreen({ route }: Props): React.JSX.Element {
  const viewModel = useDeviceStatus(route.params.itemId);

  return (
    <View style={[appStyles.whiteScreen, styles.container]}>
      <Text style={styles.title} accessibilityRole="header">
        {strings.deviceStatus.title}
      </Text>
      <Text style={styles.printerName}>{viewModel.item?.name ?? ''}</Text>
      <Text
        style={[styles.connection, connectionStyles[viewModel.connection]]}
        accessibilityLiveRegion="polite"
      >
        {CONNECTION_LABELS[viewModel.connection]}
      </Text>

      <FlatList
        style={styles.table}
        data={viewModel.rows}
        keyExtractor={row => row.key}
        renderItem={({ item }) => (
          <StatusRow label={item.label} value={item.value} tone={item.tone} />
        )}
      />

      <View style={styles.buttons}>
        <AppButton
          label={strings.deviceStatus.triggerDevice1}
          disabled={!viewModel.canTriggerDevice1}
          loading={viewModel.isTriggering}
          onPress={() => {
            viewModel.triggerDevice(1).catch(() => undefined);
          }}
          style={styles.button}
        />
        <AppButton
          label={strings.deviceStatus.triggerDevice2}
          disabled={!viewModel.canTriggerDevice2}
          loading={viewModel.isTriggering}
          onPress={() => {
            viewModel.triggerDevice(2).catch(() => undefined);
          }}
          style={styles.button}
        />
      </View>
    </View>
  );
}

const connectionStyles = StyleSheet.create<Record<PrinterConnectionState, { color: string }>>({
  checking: { color: colors.textSecondary },
  online: { color: colors.success },
  offline: { color: colors.danger },
});

const styles = StyleSheet.create({
  container: { paddingHorizontal: spacing.xxxl, paddingTop: spacing.lg },
  title: {
    color: colors.textSecondary,
    fontSize: fontSize.title1,
    fontWeight: fontWeight.semibold,
  },
  printerName: {
    color: colors.textPrimary,
    fontSize: fontSize.title3,
    fontWeight: fontWeight.medium,
    marginTop: spacing.xl,
  },
  connection: { fontSize: fontSize.xl, fontWeight: fontWeight.semibold, marginTop: spacing.xs },
  table: { flex: 1, marginTop: spacing.xl },
  buttons: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    paddingVertical: spacing.xl,
  },
  button: { width: sizes.deviceStatusButtonWidth },
});
