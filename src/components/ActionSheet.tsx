import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { strings } from '../i18n/strings';
import { colors, fontSize, radius, sizes, spacing } from '../theme/theme';
import { MODAL_ORIENTATIONS } from '../config/orientation';

export interface ActionSheetOption<T extends string> {
  value: T;
  label: string;
}

export interface ActionSheetProps<T extends string> {
  visible: boolean;
  title?: string;
  options: readonly ActionSheetOption<T>[];
  onSelect: (value: T) => void;
  onCancel: () => void;
}

/**
 * Cross-platform action sheet (UIAlertController .actionSheet equivalent).
 * Needed because Android `Alert` supports at most three buttons.
 */
export function ActionSheet<T extends string>({
  visible,
  title,
  options,
  onSelect,
  onCancel,
}: ActionSheetProps<T>): React.JSX.Element {
  return (
    <Modal
      supportedOrientations={MODAL_ORIENTATIONS}
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <Pressable
        style={styles.backdrop}
        onPress={onCancel}
        accessibilityLabel={strings.common.cancel}
      >
        <View style={styles.sheet} accessibilityViewIsModal>
          {title ? <Text style={styles.title}>{title}</Text> : null}
          {options.map(option => (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              onPress={() => onSelect(option.value)}
              style={({ pressed }) => [styles.option, pressed && styles.pressed]}
            >
              <Text style={styles.optionLabel}>{option.label}</Text>
            </Pressable>
          ))}
          <Pressable
            accessibilityRole="button"
            onPress={onCancel}
            style={({ pressed }) => [styles.option, styles.cancel, pressed && styles.pressed]}
          >
            <Text style={[styles.optionLabel, styles.cancelLabel]}>{strings.common.cancel}</Text>
          </Pressable>
        </View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.backdrop,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheet: {
    width: sizes.sheetWidth,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  title: {
    textAlign: 'center',
    color: colors.textSecondary,
    fontSize: fontSize.sm,
    paddingVertical: spacing.sm,
  },
  option: {
    paddingVertical: spacing.md,
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator,
  },
  pressed: { backgroundColor: colors.gray6 },
  optionLabel: { color: colors.info, fontSize: fontSize.lg },
  cancel: { borderTopWidth: spacing.xs, borderTopColor: colors.gray6 },
  cancelLabel: { fontWeight: '600' },
});
