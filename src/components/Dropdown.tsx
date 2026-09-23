import React, { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, fontWeight, radius, sizes, spacing } from '../theme/theme';
import { MODAL_ORIENTATIONS } from '../config/orientation';

export interface DropdownOption<T extends string> {
  value: T;
  label: string;
}

export interface DropdownProps<T extends string> {
  value: T;
  options: readonly DropdownOption<T>[];
  onChange: (value: T) => void;
  accessibilityLabel: string;
}

/** Category picker (replaces the `DropDown` CocoaPod). */
export function Dropdown<T extends string>({
  value,
  options,
  onChange,
  accessibilityLabel,
}: DropdownProps<T>): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const selected = options.find(option => option.value === value);

  const handleSelect = (next: T): void => {
    setOpen(false);
    if (next !== value) {
      onChange(next);
    }
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={selected?.label}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
      >
        <Text style={styles.triggerLabel}>{selected?.label ?? ''}</Text>
        <Text style={styles.chevron}>▾</Text>
      </Pressable>
      <Modal
        supportedOrientations={MODAL_ORIENTATIONS}
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <View style={styles.menu}>
            <FlatList
              data={options}
              keyExtractor={option => option.value}
              renderItem={({ item }) => (
                <Pressable
                  accessibilityRole="menuitem"
                  accessibilityState={{ selected: item.value === value }}
                  onPress={() => handleSelect(item.value)}
                  style={({ pressed }) => [styles.option, pressed && styles.optionPressed]}
                >
                  <Text style={[styles.optionLabel, item.value === value && styles.optionSelected]}>
                    {item.label}
                  </Text>
                </Pressable>
              )}
            />
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    minWidth: sizes.dropdownMinWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.white,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  pressed: { opacity: 0.8 },
  triggerLabel: { color: colors.textPrimary, fontSize: fontSize.lg, fontWeight: fontWeight.medium },
  chevron: { color: colors.starBlue, fontSize: fontSize.lg, marginLeft: spacing.sm },
  backdrop: {
    flex: 1,
    backgroundColor: colors.backdrop,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menu: {
    width: sizes.menuWidth,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingVertical: spacing.xs,
  },
  option: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  optionPressed: { backgroundColor: colors.gray6 },
  optionLabel: { color: colors.textPrimary, fontSize: fontSize.lg },
  optionSelected: { color: colors.starBlue, fontWeight: fontWeight.semibold },
});
