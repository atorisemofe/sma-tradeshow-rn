import React from 'react';
import { ActivityIndicator, Modal, StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, radius, spacing } from '../theme/theme';
import { MODAL_ORIENTATIONS } from '../config/orientation';

export interface LoadingOverlayProps {
  visible: boolean;
  /** Optional caption, e.g. "Discovering…" or "Printing…". */
  label?: string;
}

/** Full-screen translucent spinner (Swift `showActivitySpinner` / `showDiscoverySpinner`). */
export function LoadingOverlay({ visible, label }: LoadingOverlayProps): React.JSX.Element {
  return (
    <Modal
      supportedOrientations={MODAL_ORIENTATIONS}
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
    >
      <View style={styles.backdrop} accessibilityViewIsModal accessibilityLiveRegion="polite">
        <View style={styles.panel}>
          <ActivityIndicator size="large" color={colors.white} />
          {label ? <Text style={styles.label}>{label}</Text> : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
  },
  panel: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.lg,
    borderRadius: radius.md,
  },
  label: {
    marginLeft: spacing.sm,
    color: colors.textPrimary,
    fontSize: fontSize.xl,
  },
});
