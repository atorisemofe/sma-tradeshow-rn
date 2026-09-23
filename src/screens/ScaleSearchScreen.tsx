import React, { useLayoutEffect } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { HeaderButton } from '../components/HeaderButton';
import { ScaleListItem } from '../components/ScaleListItem';
import { useScaleDiscovery } from '../hooks/useScaleDiscovery';
import { useScaleDiscoveryOutcomeAlert, useScalePairingFlow } from '../hooks/useScalePairingFlow';
import { strings } from '../i18n/strings';
import type { RootStackScreenProps } from '../navigation/types';
import { appStyles } from '../theme/appStyles';
import { colors, fontSize, fontWeight, spacing } from '../theme/theme';

type Props = RootStackScreenProps<'ScaleSearch'>;

/**
 * Finds StarMgsIO scales and pairs the chosen one with a trade-show scale product
 * (Swift ScaleViewController). Selecting a scale opens Scale Output, which connects to it.
 */
export function ScaleSearchScreen({ navigation, route }: Props): React.JSX.Element {
  const discovery = useScaleDiscovery();
  const { selectScale } = useScalePairingFlow(route.params.itemId);
  const { discover, isDiscovering, scales, isMock } = discovery;

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <HeaderButton
          label={strings.common.retry}
          disabled={isDiscovering}
          onPress={() => discover()}
        />
      ),
    });
  }, [navigation, discover, isDiscovering]);

  useScaleDiscoveryOutcomeAlert(discovery);

  return (
    <View style={appStyles.whiteScreen}>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          {strings.scaleSearch.title}
        </Text>
        {isDiscovering ? (
          <View style={styles.discovering} accessibilityLiveRegion="polite">
            <ActivityIndicator color={colors.starBlue} />
            <Text style={styles.discoveringLabel}>{strings.scaleSearch.discovering}</Text>
          </View>
        ) : null}
      </View>
      {isMock ? <Text style={styles.mock}>{strings.scaleSearch.mockBadge}</Text> : null}
      <FlatList
        data={scales}
        keyExtractor={scale => `${scale.interfaceType}:${scale.id}`}
        renderItem={({ item }) => (
          <ScaleListItem
            scale={item}
            onPress={async scale => {
              if (await selectScale(scale)) {
                navigation.replace('ScaleOutput', { itemId: route.params.itemId });
              }
            }}
          />
        )}
        contentContainerStyle={styles.list}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.xxl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xs,
  },
  title: { color: colors.textTertiary, fontSize: fontSize.title3, fontWeight: fontWeight.bold },
  discovering: { flexDirection: 'row', alignItems: 'center', marginLeft: spacing.lg },
  discoveringLabel: { color: colors.textSecondary, fontSize: fontSize.lg, marginLeft: spacing.xs },
  mock: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
    fontStyle: 'italic',
    paddingHorizontal: spacing.xxl,
  },
  list: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xl },
});
