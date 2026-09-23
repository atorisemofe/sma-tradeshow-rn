import type { ModalProps } from 'react-native';

/**
 * Orientations every `Modal` must declare. React Native's iOS Modal defaults to portrait only, which
 * a landscape-only app can't present (dev: red "orientation mask" error + black screen; release: crash).
 */
export const MODAL_ORIENTATIONS: NonNullable<ModalProps['supportedOrientations']> = [
  'landscape-left',
  'landscape-right',
];
