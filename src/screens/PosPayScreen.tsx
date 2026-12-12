import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AppButton } from '../components/AppButton';
import { HeaderButton } from '../components/HeaderButton';
import { POS_PRODUCTS } from '../data/posProducts';
import { usePosStation } from '../hooks/usePos';
import { strings } from '../i18n/strings';
import type { RootStackScreenProps } from '../navigation/types';
import { usePosStore } from '../store/posStore';
import { colors, fontSize, fontWeight, radius, sizes, spacing } from '../theme/theme';
import type { Sale, Tender } from '../types/pos';
import { showInfoAlert } from '../utils/alerts';
import {
  changeDue,
  computeTotals,
  fakeCardApproval,
  formatMoney,
  parseMoney,
  quickTenders,
  saleLines,
} from '../utils/pos';

type Props = RootStackScreenProps<'PosPay'>;

type Method = 'cash' | 'card';
type CardStep = 'prompt' | 'processing' | 'approved';

/** Simulated terminal timing. */
const CARD_PROCESSING_MS = 1_800;
const CARD_APPROVED_MS = 900;
/** After the drawer reports closed, the change screen closes by itself. */
const DRAWER_CLOSED_DISMISS_MS = 800;

/**
 * Checkout (v2.5). Cash: pick or type the amount tendered → the receipt prints, the drawer opens and
 * the change due stays on screen until the drawer is closed (or Done). Credit: a simulated terminal
 * (present card → processing → approved) → the receipt prints; the drawer stays shut.
 */
export function PosPayScreen({ navigation }: Props): React.JSX.Element {
  const cart = usePosStore(state => state.cart);
  const settings = usePosStore(state => state.settings);
  const completeSale = usePosStore(state => state.completeSale);
  const station = usePosStation();
  const [method, setMethod] = useState<Method>('cash');
  const [tendered, setTendered] = useState<number | null>(null);
  const [otherText, setOtherText] = useState('');
  const [cardStep, setCardStep] = useState<CardStep | null>(null);
  const [sale, setSale] = useState<Sale | null>(null);
  const [finishing, setFinishing] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
    },
    [],
  );

  const money = useCallback(
    (cents: number) => formatMoney(cents, settings.currencySymbol),
    [settings.currencySymbol],
  );
  const totals = useMemo(
    () => computeTotals(saleLines(cart, POS_PRODUCTS), settings.taxRatePercent),
    [cart, settings.taxRatePercent],
  );
  const dueCents = sale?.totalCents ?? totals.totalCents;
  const busy = finishing || (cardStep !== null && cardStep !== 'prompt');

  useLayoutEffect(() => {
    navigation.setOptions({
      gestureEnabled: !sale && !busy,
      headerBackVisible: false,
      headerLeft: () =>
        sale ? null : (
          <HeaderButton
            label={strings.common.cancel}
            disabled={busy}
            onPress={() => navigation.goBack()}
          />
        ),
    });
  }, [busy, navigation, sale]);

  /** Completes the sale, prints the receipt and (cash) opens the drawer. */
  const finish = useCallback(
    async (tender: Tender) => {
      setFinishing(true);
      const completed = completeSale(tender);
      if (!completed) {
        setFinishing(false);
        navigation.goBack();
        return;
      }
      setSale(completed);
      const printError = await station.printReceipt(completed);
      if (tender.type === 'cash' && station.hasDrawer) {
        await station.openDrawer();
      }
      setFinishing(false);
      if (printError) {
        showInfoAlert(strings.pos.receiptFailedTitle, strings.pos.receiptFailedMessage(printError));
      }
    },
    [completeSale, navigation, station],
  );

  const payCash = (): void => {
    if (tendered === null) {
      return;
    }
    const change = changeDue(dueCents, tendered);
    if (change === null) {
      showInfoAlert(strings.pos.notEnough);
      return;
    }
    finish({ type: 'cash', tenderedCents: tendered, changeCents: change }).catch(() => undefined);
  };

  const presentCard = (): void => {
    setCardStep('processing');
    timers.current.push(
      setTimeout(() => {
        setCardStep('approved');
        timers.current.push(
          setTimeout(() => {
            finish({ type: 'card', ...fakeCardApproval() }).catch(() => undefined);
          }, CARD_APPROVED_MS),
        );
      }, CARD_PROCESSING_MS),
    );
  };

  // Cash: once the drawer was seen open, closing it finishes the sale screen.
  const sawDrawerOpen = useRef(false);
  const isCashDone = sale?.tender.type === 'cash' && !finishing;
  useEffect(() => {
    if (!isCashDone) {
      return;
    }
    if (station.drawerOpen === true) {
      sawDrawerOpen.current = true;
    } else if (station.drawerOpen === false && sawDrawerOpen.current) {
      const timer = setTimeout(() => navigation.goBack(), DRAWER_CLOSED_DISMISS_MS);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [isCashDone, navigation, station.drawerOpen]);

  if (sale) {
    return (
      <View style={styles.container}>
        <View style={styles.card}>
          {finishing ? (
            <View style={styles.center}>
              <ActivityIndicator color={colors.starBlue} size="large" />
              <Text style={styles.hint}>{strings.pos.printing}</Text>
            </View>
          ) : sale.tender.type === 'cash' ? (
            <View style={styles.center}>
              <Text style={styles.label}>{strings.pos.changeDue}</Text>
              <Text style={styles.amount} accessibilityLiveRegion="polite">
                {money(sale.tender.changeCents)}
              </Text>
              <Text style={styles.hint}>
                {sale.tender.changeCents > 0 ? strings.pos.closeDrawer : strings.pos.noChange}
              </Text>
              <Text style={styles.detail}>
                {`${strings.pos.paidWith(strings.pos.cash)} · ${money(
                  sale.tender.tenderedCents,
                )} · ${sale.id}`}
              </Text>
            </View>
          ) : (
            <View style={styles.center}>
              <Text style={[styles.amount, styles.approved]}>{strings.pos.approved}</Text>
              <Text style={styles.hint}>
                {strings.pos.cardDetails(
                  sale.tender.brand,
                  sale.tender.last4,
                  sale.tender.approvalCode,
                )}
              </Text>
              <Text style={styles.detail}>{`${money(sale.totalCents)} · ${sale.id}`}</Text>
            </View>
          )}
          <AppButton
            label={strings.pos.newSale}
            disabled={finishing}
            onPress={() => navigation.goBack()}
            style={styles.primary}
          />
        </View>
      </View>
    );
  }

  const tenders = quickTenders(dueCents);
  const typed = parseMoney(otherText);

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.label}>{strings.pos.amountDue}</Text>
        <Text style={styles.amount}>{money(dueCents)}</Text>

        <View style={styles.methods} accessibilityRole="tablist">
          {(['cash', 'card'] as const).map(option => (
            <Pressable
              key={option}
              accessibilityRole="tab"
              accessibilityState={{ selected: method === option, disabled: busy }}
              disabled={busy}
              onPress={() => {
                setMethod(option);
                setCardStep(null);
              }}
              style={[styles.method, method === option && styles.methodSelected]}
            >
              <Text style={[styles.methodLabel, method === option && styles.methodLabelSelected]}>
                {option === 'cash' ? strings.pos.cash : strings.pos.credit}
              </Text>
            </Pressable>
          ))}
        </View>

        {method === 'cash' ? (
          <>
            <Text style={styles.sectionLabel}>{strings.pos.tenderedLabel}</Text>
            <View style={styles.tenders}>
              {tenders.map(cents => (
                <AppButton
                  key={cents}
                  label={cents === dueCents ? `${strings.pos.exact} ${money(cents)}` : money(cents)}
                  variant={tendered === cents && !otherText ? 'primary' : 'neutral'}
                  onPress={() => {
                    setOtherText('');
                    setTendered(cents);
                  }}
                  style={styles.tender}
                />
              ))}
            </View>
            <TextInput
              value={otherText}
              onChangeText={text => {
                setOtherText(text);
                setTendered(parseMoney(text));
              }}
              placeholder={strings.pos.otherAmount}
              placeholderTextColor={colors.textMuted}
              keyboardType="decimal-pad"
              style={styles.input}
              accessibilityLabel={strings.pos.otherAmount}
            />
            {tendered !== null ? (
              <Text style={styles.hint}>
                {changeDue(dueCents, tendered) === null
                  ? strings.pos.notEnough
                  : `${strings.pos.changeDue}: ${money(changeDue(dueCents, tendered) ?? 0)}`}
              </Text>
            ) : null}
            <AppButton
              label={strings.pos.completeSale}
              disabled={
                busy ||
                tendered === null ||
                changeDue(dueCents, tendered) === null ||
                (otherText !== '' && typed === null)
              }
              onPress={payCash}
              style={styles.primary}
            />
          </>
        ) : (
          <View style={styles.center}>
            {cardStep === 'processing' ? (
              <>
                <ActivityIndicator color={colors.starBlue} size="large" />
                <Text style={styles.hint}>{strings.pos.processing}</Text>
              </>
            ) : cardStep === 'approved' ? (
              <Text style={[styles.amount, styles.approved]}>{strings.pos.approved}</Text>
            ) : (
              <>
                <Text style={styles.cardPrompt}>{strings.pos.cardPrompt}</Text>
                <Text style={styles.hint}>{strings.pos.cardHint}</Text>
                <AppButton
                  label={strings.pos.presentCard}
                  onPress={presentCard}
                  style={styles.primary}
                />
              </>
            )}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.backgroundGrouped },
  container: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    backgroundColor: colors.backgroundGrouped,
  },
  card: {
    width: sizes.posPayWidth,
    maxWidth: '100%',
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: spacing.xl,
    alignItems: 'stretch',
    gap: spacing.sm,
  },
  center: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.md },
  label: { color: colors.textSecondary, fontSize: fontSize.lg, textAlign: 'center' },
  amount: {
    color: colors.textPrimary,
    fontSize: fontSize.posAmount,
    fontWeight: fontWeight.bold,
    textAlign: 'center',
  },
  approved: { color: colors.successDark },
  hint: { color: colors.textSecondary, fontSize: fontSize.lg, textAlign: 'center' },
  detail: { color: colors.textMuted, fontSize: fontSize.base, textAlign: 'center' },
  methods: {
    flexDirection: 'row',
    borderRadius: radius.md,
    backgroundColor: colors.backgroundGrouped,
    padding: spacing.xxs,
    marginVertical: spacing.sm,
  },
  method: { flex: 1, paddingVertical: spacing.sm, borderRadius: radius.sm, alignItems: 'center' },
  methodSelected: { backgroundColor: colors.starBlue },
  methodLabel: {
    color: colors.textPrimary,
    fontSize: fontSize.xl,
    fontWeight: fontWeight.semibold,
  },
  methodLabelSelected: { color: colors.white },
  sectionLabel: { color: colors.textSecondary, fontSize: fontSize.base },
  tenders: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  tender: { width: sizes.posTenderButtonWidth, minWidth: 0 },
  input: {
    borderWidth: 1,
    borderColor: colors.separator,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: fontSize.xl,
    color: colors.textPrimary,
  },
  cardPrompt: {
    color: colors.textPrimary,
    fontSize: fontSize.title2,
    fontWeight: fontWeight.semibold,
  },
  primary: { height: sizes.posPayButtonHeight, marginTop: spacing.sm, alignSelf: 'stretch' },
});
