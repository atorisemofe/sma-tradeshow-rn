import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { AppButton } from '../components/AppButton';
import { EmptyState } from '../components/EmptyState';
import { ProductImage } from '../components/ProductImage';
import { useProductDetails } from '../hooks/useProductDetails';
import { strings } from '../i18n/strings';
import type { RootStackScreenProps } from '../navigation/types';
import { colors, fontSize, fontWeight, lineHeight, radius, sizes, spacing } from '../theme/theme';

type Props = RootStackScreenProps<'ProductInfo'>;

/** Product details: photo, tagline, description, key features and a link to part numbers. */
export function ProductInfoScreen({ navigation, route }: Props): React.JSX.Element {
  const details = useProductDetails(route.params.productId);

  if (!details) {
    return (
      <View style={styles.screen}>
        <EmptyState title={strings.catalog.empty} />
      </View>
    );
  }

  const { product, typeLabel, features } = details;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.column}>
        <Text style={styles.name} accessibilityRole="header">
          {product.item}
        </Text>
        <Text style={styles.type}>{typeLabel}</Text>

        <View style={styles.imageFrame}>
          <ProductImage imageKey={product.image} productName={product.item} style={styles.image} />
        </View>

        <AppButton
          label={strings.productInfo.viewPartNumbers}
          variant="light"
          onPress={() => navigation.navigate('PartNumbers', { productId: product.id })}
          style={styles.partNumbersButton}
        />

        {product.tagline ? <Text style={styles.sectionTitle}>{product.tagline}</Text> : null}
        <Text style={styles.body}>{product.description}</Text>

        {features.length > 0 ? (
          <>
            <Text style={styles.sectionTitle}>{strings.productInfo.keyFeatures}</Text>
            {features.map(feature => (
              <Text key={feature} style={styles.feature}>
                {feature}
              </Text>
            ))}
          </>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.starBlue },
  content: { paddingVertical: spacing.md, alignItems: 'center' },
  column: { width: '100%', maxWidth: sizes.contentMaxWidth, paddingHorizontal: spacing.xl },
  name: { color: colors.white, fontSize: fontSize.largeTitle, fontWeight: fontWeight.bold },
  type: { color: colors.textOnBrandMuted, fontSize: fontSize.md, marginTop: spacing.xs },
  imageFrame: {
    height: sizes.productInfoImageHeight,
    backgroundColor: colors.white,
    borderRadius: radius.md,
    marginTop: spacing.xl,
    padding: spacing.md,
  },
  image: { width: '100%', height: '100%' },
  partNumbersButton: { height: sizes.addButtonHeight, marginTop: spacing.xl },
  sectionTitle: {
    color: colors.textOnBrandMuted,
    fontSize: fontSize.xxl,
    fontWeight: fontWeight.bold,
    marginTop: spacing.xl,
  },
  body: {
    color: colors.white,
    fontSize: fontSize.lg,
    fontWeight: fontWeight.medium,
    marginTop: spacing.xs,
    lineHeight: lineHeight.body,
  },
  feature: {
    color: colors.white,
    fontSize: fontSize.lg,
    fontWeight: fontWeight.medium,
    lineHeight: lineHeight.body,
  },
});
