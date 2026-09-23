import React, { useCallback } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { brandImages } from '../assets/images';
import { useSplashAnimation } from '../hooks/useSplashAnimation';
import { strings } from '../i18n/strings';
import type { RootStackScreenProps } from '../navigation/types';
import { colors, sizes, spacing } from '../theme/theme';

type Props = RootStackScreenProps<'Splash'>;

/** Animated Star logo shown at launch; replaces itself with Home when the animation ends. */
export function SplashScreen({ navigation }: Props): React.JSX.Element {
  const goHome = useCallback(() => {
    navigation.reset({ index: 0, routes: [{ name: 'Home' }] });
  }, [navigation]);
  const { scale, opacity } = useSplashAnimation(goHome);

  return (
    <View
      style={styles.container}
      accessible
      accessibilityLabel={strings.splash.accessibilityLabel}
    >
      <Animated.Image
        source={brandImages.logoWhite}
        resizeMode="contain"
        style={[styles.logo, { opacity, transform: [{ scale }] }]}
      />
      <Animated.Image
        source={brandImages.alwaysLeadingWhite}
        resizeMode="contain"
        style={[styles.tagline, { opacity }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.starBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: sizes.splashLogo,
  tagline: { ...sizes.splashTagline, marginTop: spacing.xs },
});
