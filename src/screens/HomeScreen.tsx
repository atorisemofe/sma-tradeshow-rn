import React from 'react';
import {
  Animated,
  Image,
  Pressable,
  StyleSheet,
  Text,
  type ImageSourcePropType,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { brandImages, iconImages } from '../assets/images';
import { useAppVersions } from '../hooks/useAppVersions';
import { useHomeIntroAnimation } from '../hooks/useHomeIntroAnimation';
import { strings } from '../i18n/strings';
import type { RootStackScreenProps } from '../navigation/types';
import { colors, fontFamily, fontSize, radius, shadows, sizes, spacing } from '../theme/theme';

type Props = RootStackScreenProps<'Home'>;

interface HomeTileProps {
  label: string;
  icon: ImageSourcePropType;
  onPress: () => void;
}

/** Large white square button with an icon and caption (Swift buttonConfiguration, 260×260). */
function HomeTile({ label, icon, onPress }: HomeTileProps): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, pressed && styles.tilePressed]}
    >
      <Image source={icon} style={styles.tileIcon} resizeMode="contain" />
      <Text style={styles.tileLabel}>{label}</Text>
    </Pressable>
  );
}

/** Home: choose Product Catalog, Tradeshow or POS Shop mode. Shows app and printer SDK versions. */
export function HomeScreen({ navigation }: Props): React.JSX.Element {
  const { textOpacity, buttonScale, buttonOpacity } = useHomeIntroAnimation();
  const versions = useAppVersions();

  return (
    <SafeAreaView style={styles.container}>
      <Image
        source={brandImages.logoBackground}
        style={styles.backgroundLogo}
        resizeMode="contain"
      />

      <Animated.View style={[styles.header, { opacity: textOpacity }]}>
        <Text style={styles.welcome} accessibilityRole="header">
          {strings.home.welcome}
        </Text>
        <Text style={styles.subtitle}>{strings.home.selectOption}</Text>
      </Animated.View>

      <Animated.View
        style={[styles.tiles, { opacity: buttonOpacity, transform: [{ scale: buttonScale }] }]}
      >
        <HomeTile
          label={strings.home.productCatalog}
          icon={iconImages.catalog}
          onPress={() => navigation.navigate('Catalog')}
        />
        <HomeTile
          label={strings.home.tradeShow}
          icon={iconImages.tradeShow}
          onPress={() => navigation.navigate('TradeShowMain')}
        />
        <HomeTile
          label={strings.home.posShop}
          icon={iconImages.cashdrawers}
          onPress={() => navigation.navigate('PosShop')}
        />
      </Animated.View>

      <Animated.View style={[styles.footer, { opacity: textOpacity }]}>
        <Text style={styles.version}>{strings.home.version(versions.app)}</Text>
        <Text style={styles.version}>{strings.home.sdkVersion(versions.sdk)}</Text>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.starBlue },
  backgroundLogo: {
    position: 'absolute',
    right: spacing.xxxl,
    bottom: 0,
    ...sizes.homeBackgroundLogo,
    opacity: 0.6,
  },
  header: { marginTop: sizes.homeHeaderTop, marginHorizontal: spacing.lg },
  welcome: { color: colors.white, fontFamily: fontFamily.heading, fontSize: fontSize.display },
  subtitle: {
    color: colors.white,
    fontFamily: fontFamily.body,
    fontSize: fontSize.base,
    marginTop: spacing.xl,
  },
  tiles: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: sizes.homeTileGap,
  },
  tile: {
    width: sizes.homeButton,
    height: sizes.homeButton,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.card,
  },
  tilePressed: { opacity: 0.85 },
  tileIcon: { width: sizes.homeButtonIcon, height: sizes.homeButtonIcon },
  tileLabel: {
    color: colors.starBlue,
    fontFamily: fontFamily.bodySemiBold,
    fontSize: fontSize.base,
    marginTop: spacing.sm,
  },
  footer: { alignItems: 'center', paddingBottom: spacing.md },
  version: { color: colors.white, fontSize: fontSize.xs, marginTop: spacing.xxs },
});
