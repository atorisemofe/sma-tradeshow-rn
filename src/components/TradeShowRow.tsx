import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useReorderableDrag } from 'react-native-reorderable-list';
import { iconImages } from '../assets/images';
import { strings } from '../i18n/strings';
import type { DrawerChannel } from '../types/printer';
import type { TradeShowItem } from '../types/tradeShow';
import type { TradeShowRowPresentation } from '../utils/tradeShowRow';
import { colors, fontSize, fontWeight, radius, sizes, spacing } from '../theme/theme';
import { AppButton } from './AppButton';
import { ProductImage } from './ProductImage';

export interface TradeShowRowProps {
  item: TradeShowItem;
  presentation: TradeShowRowPresentation;
  onInfo: (item: TradeShowItem) => void;
  onConnectToggle: (item: TradeShowItem) => void;
  onTestPrint: (item: TradeShowItem) => void;
  /** Opens a drawer: the CD5 itself (channel 1) or one of an mC-Connect Drawer's channels. */
  onOpenDrawer: (item: TradeShowItem, channel: DrawerChannel) => void;
  onScaleOutput: (item: TradeShowItem) => void;
  onScannerOutput: (item: TradeShowItem) => void;
  onDeviceStatus: (item: TradeShowItem) => void;
}

/**
 * One product on the Trade Show screen (TradeShowMainTableViewCell).
 * Must be rendered inside a `ReorderableList` – the ≡ handle starts a drag.
 */
export function TradeShowRow({
  item,
  presentation,
  onInfo,
  onConnectToggle,
  onTestPrint,
  onOpenDrawer,
  onScaleOutput,
  onScannerOutput,
  onDeviceStatus,
}: TradeShowRowProps): React.JSX.Element {
  const drag = useReorderableDrag();

  return (
    <View style={styles.card}>
      <ProductImage imageKey={item.image} productName={item.name} style={styles.image} />

      <View style={styles.body}>
        <View style={styles.headerRow}>
          <View style={styles.titleBlock}>
            <Text style={styles.type} numberOfLines={1}>
              {presentation.typeLabel}
            </Text>
            <View style={styles.nameRow}>
              <Text style={styles.name} numberOfLines={1}>
                {item.name}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${strings.tradeShow.info}: ${item.name}`}
                hitSlop={spacing.xs}
                onPress={() => onInfo(item)}
              >
                <Text style={styles.infoGlyph}>ⓘ</Text>
              </Pressable>
            </View>
            {presentation.macLabel ? <Text style={styles.mac}>{presentation.macLabel}</Text> : null}
            {presentation.showDeferredNote ? (
              <Text style={styles.deferred}>{strings.tradeShow.comingInV2}</Text>
            ) : null}
            {presentation.note ? <Text style={styles.deferred}>{presentation.note}</Text> : null}
          </View>

          {presentation.showConnectionInfo ? (
            <View style={styles.connection}>
              <Text style={[styles.connectionLabel, toneStyles[presentation.connectionTone]]}>
                {presentation.connectionLabel}
              </Text>
              {presentation.showBluetoothBadge ? (
                <Image
                  source={iconImages.bluetooth}
                  style={styles.bluetooth}
                  resizeMode="contain"
                />
              ) : null}
            </View>
          ) : null}
        </View>

        <View style={styles.actions}>
          {presentation.showConnectButton ? (
            <AppButton
              label={presentation.connectLabel}
              variant={presentation.isConnected ? 'danger' : 'primary'}
              disabled={!presentation.connectEnabled}
              onPress={() => onConnectToggle(item)}
              style={styles.actionButton}
            />
          ) : null}
          {presentation.showPrintButton ? (
            <AppButton
              label={strings.tradeShow.testPrint}
              disabled={!presentation.printEnabled}
              onPress={() => onTestPrint(item)}
              style={styles.actionButton}
            />
          ) : null}
          {presentation.showOpenDrawerButton ? (
            <AppButton
              label={strings.tradeShow.openDrawer}
              disabled={!presentation.openDrawerEnabled}
              onPress={() => onOpenDrawer(item, 1)}
              style={styles.actionButton}
            />
          ) : null}
          {presentation.showScaleOutputButton ? (
            <AppButton
              label={strings.tradeShow.scaleOutput}
              disabled={!presentation.scaleOutputEnabled}
              onPress={() => onScaleOutput(item)}
              style={styles.actionButton}
            />
          ) : null}
          {presentation.showScannerOutputButton ? (
            <AppButton
              label={strings.tradeShow.scannerOutput}
              disabled={!presentation.scannerOutputEnabled}
              onPress={() => onScannerOutput(item)}
              style={styles.actionButton}
            />
          ) : null}
          {presentation.showStatusButton ? (
            <AppButton
              label={strings.tradeShow.deviceStatus}
              disabled={!presentation.statusEnabled}
              onPress={() => onDeviceStatus(item)}
              style={styles.actionButton}
            />
          ) : null}
        </View>

        {presentation.drawerLines.map(line => (
          <View key={line.channel} style={styles.drawerLine}>
            <View style={styles.drawerText}>
              <Text style={styles.drawerName}>{line.name}</Text>
              <Text style={[styles.drawerDetail, drawerToneStyles[line.tone]]}>{line.detail}</Text>
            </View>
            <AppButton
              label={strings.tradeShow.openDrawer}
              accessibilityLabel={`${strings.tradeShow.openDrawer}: ${line.name}`}
              disabled={!line.openEnabled}
              onPress={() => onOpenDrawer(item, line.channel)}
              style={styles.actionButton}
            />
          </View>
        ))}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${strings.common.dragToReorder}: ${item.name}`}
        onPressIn={drag}
        hitSlop={spacing.xs}
        style={styles.handle}
      >
        <Text style={styles.handleGlyph}>≡</Text>
      </Pressable>
    </View>
  );
}

const toneStyles = StyleSheet.create<
  Record<TradeShowRowPresentation['connectionTone'], { color: string }>
>({
  connected: { color: colors.success },
  pending: { color: colors.textSecondary },
  disconnected: { color: colors.danger },
});

const drawerToneStyles = StyleSheet.create<
  Record<TradeShowRowPresentation['drawerLines'][number]['tone'], { color: string }>
>({
  // Same colours as a station's drawer lines.
  connected: { color: colors.successDark },
  pending: { color: colors.textSecondary },
  neutral: { color: colors.textSecondary },
});

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: radius.md,
    padding: spacing.lg,
  },
  image: { width: sizes.tradeShowRowImage, height: sizes.tradeShowRowImage },
  body: { flex: 1, marginLeft: spacing.xs },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start' },
  titleBlock: { flex: 1 },
  type: { color: colors.textSecondary, fontSize: fontSize.sm },
  nameRow: { flexDirection: 'row', alignItems: 'center' },
  name: {
    color: colors.textPrimary,
    fontSize: fontSize.title2,
    fontWeight: fontWeight.semibold,
    flexShrink: 1,
  },
  infoGlyph: { color: colors.info, fontSize: fontSize.title3, marginLeft: spacing.xs },
  mac: { color: colors.textSecondary, fontSize: fontSize.sm, marginTop: spacing.xxs },
  deferred: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
    marginTop: spacing.xs,
    fontStyle: 'italic',
  },
  connection: { flexDirection: 'row', alignItems: 'center' },
  connectionLabel: { fontSize: fontSize.sm },

  bluetooth: {
    width: sizes.bluetoothIcon,
    height: sizes.bluetoothIcon,
    marginLeft: spacing.xs,
    tintColor: colors.info,
  },
  actions: { flexDirection: 'row', marginTop: spacing.xl, gap: spacing.lg },
  actionButton: { minWidth: sizes.actionButtonWidth },
  drawerLine: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator,
  },
  drawerText: { flex: 1 },
  drawerName: { color: colors.textPrimary, fontSize: fontSize.lg, fontWeight: fontWeight.medium },
  drawerDetail: { fontSize: fontSize.sm, marginTop: spacing.xxs },
  handle: { paddingHorizontal: spacing.sm, alignSelf: 'stretch', justifyContent: 'center' },
  handleGlyph: { color: colors.disabled, fontSize: sizes.dragHandle },
});
