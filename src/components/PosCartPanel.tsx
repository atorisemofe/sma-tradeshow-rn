import React from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { strings } from '../i18n/strings';
import type { SaleLine, Totals } from '../types/pos';
import { colors, fontSize, fontWeight, radius, sizes, spacing } from '../theme/theme';
import { AppButton } from './AppButton';

export interface PosCartPanelProps {
  lines: SaleLine[];
  totals: Totals;
  taxLabel: string;
  money: (cents: number) => string;
  onChangeQuantity: (productId: string, quantity: number) => void;
  onPay: () => void;
  onVoid: () => void;
  onNoSale: () => void;
  onReprint: () => void;
  canReprint: boolean;
  isBusy: boolean;
}

/** The current sale: lines with − / + quantity, running totals and the sale buttons. */
export function PosCartPanel({
  lines,
  totals,
  taxLabel,
  money,
  onChangeQuantity,
  onPay,
  onVoid,
  onNoSale,
  onReprint,
  canReprint,
  isBusy,
}: PosCartPanelProps): React.JSX.Element {
  const isEmpty = lines.length === 0;
  return (
    <View style={styles.panel}>
      <View style={styles.titleRow}>
        <Text style={styles.title} accessibilityRole="header">
          {strings.pos.cartTitle}
        </Text>
        <Text style={styles.count}>{strings.pos.itemCount(totals.itemCount)}</Text>
      </View>

      <FlatList
        style={styles.list}
        data={lines}
        keyExtractor={line => line.productId}
        ListEmptyComponent={<Text style={styles.empty}>{strings.pos.emptyCart}</Text>}
        renderItem={({ item: line }) => (
          <View style={styles.line}>
            <View style={styles.lineText}>
              <Text style={styles.lineName} numberOfLines={1}>
                {line.name}
              </Text>
              <Text style={styles.lineEach}>{strings.pos.each(money(line.unitCents))}</Text>
            </View>
            <View style={styles.quantity}>
              <QuantityButton
                glyph="−"
                label={strings.pos.decrease(line.name)}
                onPress={() => onChangeQuantity(line.productId, line.quantity - 1)}
              />
              <Text style={styles.quantityValue}>{line.quantity}</Text>
              <QuantityButton
                glyph="+"
                label={strings.pos.increase(line.name)}
                onPress={() => onChangeQuantity(line.productId, line.quantity + 1)}
              />
            </View>
            <Text style={styles.lineTotal}>{money(line.totalCents)}</Text>
          </View>
        )}
      />

      <View style={styles.totals}>
        <TotalRow label={strings.pos.subtotal} value={money(totals.subtotalCents)} />
        <TotalRow label={taxLabel} value={money(totals.taxCents)} />
        <TotalRow label={strings.pos.total} value={money(totals.totalCents)} strong />
      </View>

      <View style={styles.actions}>
        <AppButton
          label={strings.pos.void}
          variant="neutral"
          disabled={isEmpty || isBusy}
          onPress={onVoid}
          style={styles.action}
        />
        <AppButton
          label={strings.pos.noSale}
          variant="neutral"
          disabled={isBusy}
          onPress={onNoSale}
          style={styles.action}
        />
        <AppButton
          label={strings.pos.reprint}
          variant="neutral"
          disabled={!canReprint || isBusy}
          onPress={onReprint}
          style={styles.action}
        />
      </View>
      <AppButton
        label={`${strings.pos.pay} ${money(totals.totalCents)}`}
        disabled={isEmpty || isBusy}
        onPress={onPay}
        style={styles.pay}
      />
    </View>
  );
}

function QuantityButton({
  glyph,
  label,
  onPress,
}: {
  glyph: string;
  label: string;
  onPress: () => void;
}): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={spacing.xxs}
      onPress={onPress}
      style={({ pressed }) => [styles.quantityButton, pressed && styles.pressed]}
    >
      <Text style={styles.quantityGlyph}>{glyph}</Text>
    </Pressable>
  );
}

function TotalRow({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}): React.JSX.Element {
  return (
    <View style={styles.totalRow}>
      <Text style={[styles.totalLabel, strong && styles.strong]}>{label}</Text>
      <Text style={[styles.totalValue, strong && styles.strong]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    flex: 1,
    backgroundColor: colors.white,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  title: { color: colors.textTertiary, fontSize: fontSize.xl, fontWeight: fontWeight.bold },
  count: { color: colors.textSecondary, fontSize: fontSize.base },
  list: { flex: 1, marginTop: spacing.xs },
  empty: {
    marginTop: spacing.xl,
    color: colors.textSecondary,
    fontSize: fontSize.lg,
    textAlign: 'center',
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
    gap: spacing.xs,
  },
  lineText: { flex: 1 },
  lineName: { color: colors.textPrimary, fontSize: fontSize.base, fontWeight: fontWeight.medium },
  lineEach: { color: colors.textSecondary, fontSize: fontSize.xs },
  quantity: { flexDirection: 'row', alignItems: 'center', gap: spacing.xxs },
  quantityButton: {
    width: sizes.posQuantityButton,
    height: sizes.posQuantityButton,
    borderRadius: radius.pill,
    backgroundColor: colors.backgroundGrouped,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
  quantityGlyph: { color: colors.starBlue, fontSize: fontSize.xl, fontWeight: fontWeight.bold },
  quantityValue: {
    minWidth: sizes.posQuantityButton,
    textAlign: 'center',
    color: colors.textPrimary,
    fontSize: fontSize.lg,
  },
  lineTotal: {
    minWidth: sizes.actionButtonWidth / 2,
    textAlign: 'right',
    color: colors.textPrimary,
    fontSize: fontSize.base,
    fontWeight: fontWeight.semibold,
  },
  totals: {
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator,
    gap: spacing.xxs,
  },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between' },
  totalLabel: { color: colors.textSecondary, fontSize: fontSize.lg },
  totalValue: { color: colors.textPrimary, fontSize: fontSize.lg },
  strong: { color: colors.textPrimary, fontSize: fontSize.xxl, fontWeight: fontWeight.bold },
  actions: { flexDirection: 'row', gap: spacing.xs, marginTop: spacing.md },
  action: { flex: 1, minWidth: 0 },
  pay: { marginTop: spacing.sm, height: sizes.posPayButtonHeight },
});
