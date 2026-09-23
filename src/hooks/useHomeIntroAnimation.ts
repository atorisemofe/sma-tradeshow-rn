import { useEffect, useRef } from 'react';
import { Animated } from 'react-native';
import { animation } from '../theme/theme';

export interface HomeIntroAnimation {
  /** Opacity of the welcome / subtitle / version labels. */
  textOpacity: Animated.Value;
  /** Scale and opacity of the two big buttons (spring "pop" from 10 %). */
  buttonScale: Animated.Value;
  buttonOpacity: Animated.Value;
}

/** Home screen intro (HomeViewController): labels fade in, then the buttons spring in. */
export function useHomeIntroAnimation(): HomeIntroAnimation {
  const textOpacity = useRef(new Animated.Value(0)).current;
  const buttonScale = useRef(new Animated.Value(0.1)).current;
  const buttonOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const intro = Animated.sequence([
      Animated.timing(textOpacity, {
        toValue: 1,
        duration: animation.fadeInMs,
        useNativeDriver: true,
      }),
      Animated.delay(animation.homeButtonDelayMs),
      Animated.parallel([
        Animated.spring(buttonScale, {
          toValue: 1,
          friction: 4,
          tension: 60,
          useNativeDriver: true,
        }),
        Animated.timing(buttonOpacity, { toValue: 1, duration: 400, useNativeDriver: true }),
      ]),
    ]);
    intro.start();
    return () => intro.stop();
  }, [textOpacity, buttonScale, buttonOpacity]);

  return { textOpacity, buttonScale, buttonOpacity };
}
