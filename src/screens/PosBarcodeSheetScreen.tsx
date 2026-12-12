import React, { useLayoutEffect, useMemo } from 'react';
import { SectionList, StyleSheet, Text, View } from 'react-native';
import { BarcodeView } from '../components/BarcodeView';
import { HeaderButton } from '../components/HeaderButton';
import { POS_CATEGORIES, posProductsIn } from '../data/posProducts';
import { usePosStation } from '../hooks/usePos';
import { strings } from '../i18n/strings';
import type { RootStackScreenProps } from '../navigation/types';
import { usePosStore } from '../store/posStore';
import { colors, fontSize, fontWeight, radius, spacing } from '../theme/theme';
import { formatMoney } from '../utils/pos';

type Props = RootStackScreenProps<'PosBarcodeSheet'>;

/**
 * Every shop product with its barcode (v2.5), by section, to scan at the booth — off this screen or
 * from the printed sheet (Print).
 */
export function PosBarcodeSheetScreen({ navigation }: Props): React.JSX.Element {
  const currency = usePosStore(state => state.settings.currencySymbol);
  const station = usePosStation();
  const sections = useMemo(
    () =>
      POS_CATEGORIES.map(category => ({
        title: strings.pos.categories[category],
        data: posProductsIn(category),
      })),
    [],
  );

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <HeaderButton
          label={strings.pos.printBarcodes}
          disabled={!station.hasPrinter || station.isPrinting}
          onPress={() => {
            station.printBarcodeSheet().catch(() => undefined);
          }}
        />
      ),
    });
  }, [navigation, station]);

  return (
    <SectionList
      style={styles.screen}
      contentContainerStyle={styles.content}
      sections={sections}
      keyExtractor={product => product.id}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={<Text style={styles.hint}>{strings.pos.barcodeSheetHint}</Text>}
      renderSectionHeader={({ section }) => (
        <Text style={styles.sectionTitle} accessibilityRole="header">
          {section.title}
        </Text>
      )}
      renderItem={({ item }) => (
        <View style={styles.row}>
          <View style={styles.text}>
            <Text style={styles.name}>{item.name}</Text>
            <Text style={styles.price}>{formatMoney(item.priceCents, currency)}</Text>
          </View>
          <BarcodeView value={item.barcode} />
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.backgroundGrouped },
  content: { padding: spacing.lg, gap: spacing.xs },
  hint: { color: colors.textSecondary, fontSize: fontSize.lg, marginBottom: spacing.sm },
  sectionTitle: {
    marginTop: spacing.lg,
    marginBottom: spacing.xs,
    color: colors.textTertiary,
    fontSize: fontSize.xl,
    fontWeight: fontWeight.bold,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: radius.md,
    padding: spacing.sm,
    marginBottom: spacing.xs,
  },
  text: { flex: 1 },
  name: { color: colors.textPrimary, fontSize: fontSize.lg, fontWeight: fontWeight.semibold },
  price: { color: colors.textSecondary, fontSize: fontSize.base },
});
