import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useReorderableDrag } from 'react-native-reorderable-list';
import { strings } from '../i18n/strings';
import type { DrawerChannel } from '../types/printer';
import type { Station } from '../types/station';
import type { TradeShowItem } from '../types/tradeShow';
import type { StationCardPresentation, Tone } from '../utils/stationCard';
import { colors, fontSize, fontWeight, radius, sizes, spacing } from '../theme/theme';
import { AppButton } from './AppButton';
import { ProductImage } from './ProductImage';

export interface StationCardProps {
  station: Station;
  presentation: StationCardPresentation;
  onConnectToggle: (station: Station) => void;
  onEdit: (station: Station) => void;
  onInfo: (item: TradeShowItem) => void;
  onPairPrinter: (item: TradeShowItem) => void;
  onTestPrint: (item: TradeShowItem) => void;
  onDeviceStatus: (item: TradeShowItem) => void;
  /** Opens the station drawer on `channel` (1 or 2). */
  onOpenDrawer: (station: Station, channel: DrawerChannel) => void;
  onPairScanner: (item: TradeShowItem) => void;
  onScannerOutput: (item: TradeShowItem) => void;
}

/**
 * A station on the Trade Show screen: one printer with its cash drawers and scanner, connected
 * together. Must be rendered inside a `ReorderableList` – the ≡ handle starts a drag.
 */
export function StationCard({
  station,
  presentation,
  onConnectToggle,
  onEdit,
  onInfo,
  onPairPrinter,
  onTestPrint,
  onDeviceStatus,
  onOpenDrawer,
  onPairScanner,
  onScannerOutput,
}: StationCardProps): React.JSX.Element {
  const drag = useReorderableDrag();
  const { printer, drawers, scanner } = presentation;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.titleBlock}>
          <Text style={styles.kicker}>{strings.stations.stationLabel}</Text>
          <Text style={styles.name} numberOfLines={1} accessibilityRole="header">
            {station.name}
          </Text>
        </View>
        <Text
          style={[styles.status, toneStyles[presentation.statusTone]]}
          accessibilityLiveRegion="polite"
        >
          {presentation.statusLabel}
        </Text>
        <View style={styles.headerActions}>
          <AppButton
            label={strings.stations.editStation}
            variant="neutral"
            onPress={() => onEdit(station)}
          />
          {printer?.isPaired ? (
            <AppButton
              label={presentation.connectLabel}
              variant={presentation.isActive ? 'danger' : 'primary'}
              onPress={() => onConnectToggle(station)}
            />
          ) : printer ? (
            <AppButton
              label={strings.stations.pairPrinter}
              onPress={() => onPairPrinter(printer.item)}
            />
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${strings.common.dragToReorder}: ${station.name}`}
          onPressIn={drag}
          hitSlop={spacing.xs}
          style={styles.handle}
        >
          <Text style={styles.handleGlyph}>≡</Text>
        </Pressable>
      </View>

      {printer ? (
        <MemberLine
          item={printer.item}
          name={printer.item.name}
          detail={printer.detail}
          tone={printer.isPaired ? 'neutral' : 'disconnected'}
          onInfo={onInfo}
        >
          <>
            <AppButton
              label={strings.tradeShow.testPrint}
              disabled={!printer.actionsEnabled}
              onPress={() => onTestPrint(printer.item)}
              style={styles.lineButton}
            />
            <AppButton
              label={strings.tradeShow.deviceStatus}
              disabled={!printer.actionsEnabled}
              onPress={() => onDeviceStatus(printer.item)}
              style={styles.lineButton}
            />
          </>
        </MemberLine>
      ) : null}

      {drawers.map(drawer => (
        <MemberLine
          key={`drawer-${drawer.channel}`}
          item={drawer.item}
          name={drawer.name}
          detail={drawer.detail}
          tone={drawer.tone}
          onInfo={onInfo}
        >
          <AppButton
            label={strings.tradeShow.openDrawer}
            accessibilityLabel={`${strings.tradeShow.openDrawer} ${drawer.name}, ${drawer.detail}`}
            disabled={!drawer.openEnabled}
            onPress={() => onOpenDrawer(station, drawer.channel)}
            style={styles.lineButton}
          />
        </MemberLine>
      ))}

      {scanner ? (
        <MemberLine
          item={scanner.item}
          name={scanner.item.name}
          detail={scanner.detail}
          tone={scanner.tone}
          onInfo={onInfo}
        >
          {scanner.needsPairing ? (
            <AppButton
              label={strings.stations.pair}
              onPress={() => onPairScanner(scanner.item)}
              style={styles.lineButton}
            />
          ) : scanner.unsupported ? null : (
            <AppButton
              label={strings.tradeShow.scannerOutput}
              disabled={!scanner.outputEnabled}
              onPress={() => onScannerOutput(scanner.item)}
              style={styles.lineButton}
            />
          )}
        </MemberLine>
      ) : null}
    </View>
  );
}

interface MemberLineProps {
  item: TradeShowItem | null;
  name: string;
  detail: string;
  tone: Tone;
  onInfo: (item: TradeShowItem) => void;
  children?: React.ReactNode;
}

function MemberLine({
  item,
  name,
  detail,
  tone,
  onInfo,
  children,
}: MemberLineProps): React.JSX.Element {
  return (
    <View style={styles.line}>
      {item ? (
        <ProductImage imageKey={item.image} productName={item.name} style={styles.image} />
      ) : (
        <View style={styles.image} />
      )}
      <View style={styles.lineText}>
        <View style={styles.lineNameRow}>
          <Text style={styles.lineName} numberOfLines={1}>
            {name}
          </Text>
          {item ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${strings.tradeShow.info}: ${item.name}`}
              hitSlop={spacing.xs}
              onPress={() => onInfo(item)}
            >
              <Text style={styles.infoGlyph}>ⓘ</Text>
            </Pressable>
          ) : null}
        </View>
        <Text style={[styles.lineDetail, toneStyles[tone]]} numberOfLines={1}>
          {detail}
        </Text>
      </View>
      <View style={styles.lineActions}>{children}</View>
    </View>
  );
}

const toneStyles = StyleSheet.create<Record<Tone, { color: string }>>({
  connected: { color: colors.successDark },
  pending: { color: colors.textSecondary },
  disconnected: { color: colors.danger },
  neutral: { color: colors.textSecondary },
});

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.md,
    padding: spacing.lg,
    borderLeftWidth: spacing.xs,
    borderLeftColor: colors.starBlueDark,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  titleBlock: { flex: 1 },
  kicker: { color: colors.textSecondary, fontSize: fontSize.sm, fontWeight: fontWeight.semibold },
  name: { color: colors.textPrimary, fontSize: fontSize.title2, fontWeight: fontWeight.semibold },
  status: { fontSize: fontSize.lg, fontWeight: fontWeight.semibold },
  headerActions: { flexDirection: 'row', gap: spacing.md },
  handle: { paddingHorizontal: spacing.sm, alignSelf: 'stretch', justifyContent: 'center' },
  handleGlyph: { color: colors.disabled, fontSize: sizes.dragHandle },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator,
  },
  image: { width: sizes.stationLineImage, height: sizes.stationLineImage },
  lineText: { flex: 1, marginLeft: spacing.md },
  lineNameRow: { flexDirection: 'row', alignItems: 'center' },
  lineName: {
    color: colors.textPrimary,
    fontSize: fontSize.lg,
    fontWeight: fontWeight.semibold,
    flexShrink: 1,
  },
  infoGlyph: { color: colors.info, fontSize: fontSize.lg, marginLeft: spacing.xs },
  lineDetail: { fontSize: fontSize.md, marginTop: spacing.xxs },
  lineActions: { flexDirection: 'row', gap: spacing.md },
  lineButton: { minWidth: sizes.actionButtonWidth },
});
