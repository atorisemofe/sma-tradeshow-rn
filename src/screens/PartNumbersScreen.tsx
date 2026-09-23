import React from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState } from '../components/EmptyState';
import { useProductDetails } from '../hooks/useProductDetails';
import { strings } from '../i18n/strings';
import type { RootStackScreenProps } from '../navigation/types';
import type { PartNumberRow } from '../types/catalog';
import { colors, fontSize, fontWeight, sizes, spacing } from '../theme/theme';

type Props = RootStackScreenProps<'PartNumbers'>;

interface PartNumberItemProps {
  row: PartNumberRow;
  index: number;
}

function PartNumberItem({ row, index }: PartNumberItemProps): React.JSX.Element {
  return (
    <View style={[styles.row, index % 2 === 1 && styles.rowAlt]}>
      <Text style={[styles.cell, styles.partCell]}>{row.partNumber}</Text>
      <Text style={[styles.cell, styles.modelCell]}>{row.modelName}</Text>
      <Text style={[styles.cell, styles.descriptionCell]}>{row.description}</Text>
    </View>
  );
}

/** Full-screen modal listing SKUs (part number, model, description) with zebra rows. */
export function PartNumbersScreen({ navigation, route }: Props): React.JSX.Element {
  const details = useProductDetails(route.params.productId);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <Text style={styles.title} accessibilityRole="header">
          {details
            ? `${details.product.item} – ${strings.partNumbers.title}`
            : strings.partNumbers.title}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={strings.common.close}
          hitSlop={spacing.sm}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.close}>✕</Text>
        </Pressable>
      </View>
      <View style={styles.headerRow}>
        <Text style={[styles.headerCell, styles.partCell]}>{strings.partNumbers.partNumber}</Text>
        <Text style={[styles.headerCell, styles.modelCell]}>{strings.partNumbers.model}</Text>
        <Text style={[styles.headerCell, styles.descriptionCell]}>
          {strings.partNumbers.description}
        </Text>
      </View>
      <FlatList
        data={details?.partNumbers ?? []}
        keyExtractor={(row, index) => `${row.partNumber}-${index}`}
        renderItem={({ item, index }) => <PartNumberItem row={item} index={index} />}
        ListEmptyComponent={<EmptyState title={strings.catalog.empty} />}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.white },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  title: { color: colors.textPrimary, fontSize: fontSize.xxl, fontWeight: fontWeight.semibold },
  close: { color: colors.textSecondary, fontSize: fontSize.title2 },
  headerRow: {
    flexDirection: 'row',
    backgroundColor: colors.starBlue,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  headerCell: { color: colors.white, fontSize: fontSize.lg, fontWeight: fontWeight.semibold },
  row: {
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.white,
  },
  rowAlt: { backgroundColor: colors.gray6 },
  cell: { color: colors.textPrimary, fontSize: fontSize.lg },
  partCell: { width: sizes.partNumberColumn },
  modelCell: { width: sizes.modelColumn, paddingRight: spacing.md },
  descriptionCell: { flex: 1 },
});
