import { Alert } from 'react-native';
import { strings } from '../i18n/strings';

/** Shows a single-button informational alert. */
export function showInfoAlert(title: string, message?: string, onDismiss?: () => void): void {
  Alert.alert(title, message, [{ text: strings.common.ok, onPress: onDismiss }], {
    cancelable: false,
  });
}

interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel?: string;
  /** Renders the confirm button in the destructive style (iOS). */
  destructive?: boolean;
}

/**
 * Shows a two-button confirmation alert.
 * @returns `true` when the user confirms, `false` when they cancel.
 */
export function confirmAlert(options: ConfirmOptions): Promise<boolean> {
  return new Promise(resolve => {
    Alert.alert(
      options.title,
      options.message,
      [
        {
          text: options.cancelLabel ?? strings.common.cancel,
          style: 'cancel',
          onPress: () => resolve(false),
        },
        {
          text: options.confirmLabel,
          style: options.destructive ? 'destructive' : 'default',
          onPress: () => resolve(true),
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}
