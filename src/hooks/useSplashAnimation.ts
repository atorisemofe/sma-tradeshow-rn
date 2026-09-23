import { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';
import { animation } from '../theme/theme';

/**
 * Splash logo animation (LandingPageViewController): after a short delay the logo shrinks to 10 %
 * and fades out, then `onFinished` is called.
 *
 * @returns Animated values for the logo's scale and the logo/tagline opacity.
 */
export function useSplashAnimation(onFinished: () => void): {
  scale: Animated.Value;
  opacity: Animated.Value;
} {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  const finishedRef = useRef(onFinished);
  finishedRef.current = onFinished;

  useEffect(() => {
    const sequence = Animated.sequence([
      Animated.delay(animation.splashDelayMs),
      Animated.parallel([
        Animated.timing(scale, {
          toValue: 0.1,
          duration: animation.splashDurationMs,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0,
          duration: animation.splashDurationMs,
          useNativeDriver: true,
        }),
      ]),
    ]);
    sequence.start(({ finished }) => {
      if (finished) {
        finishedRef.current();
      }
    });
    return () => sequence.stop();
  }, [scale, opacity]);

  return { scale, opacity };
}
