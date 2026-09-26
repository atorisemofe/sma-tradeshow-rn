import React, { useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import { strings } from '../i18n/strings';
import { colors, fontSize, fontWeight, radius, sizes, spacing } from '../theme/theme';

export interface SwipeableEntryProps {
  /** Spoken name of the row / card (VoiceOver actions). */
  accessibilityName: string;
  /** Swipe right-to-left reveals a red Delete. Tap it to delete (the caller confirms). */
  onDelete: () => void;
  /** Swipe left-to-right reveals Edit (stations). Omit for no left action. */
  onEdit?: () => void;
  /** Called when this entry starts opening, so the list can close any other open entry. */
  onWillOpen: (methods: SwipeableMethods) => void;
  children: React.ReactNode;
}

/**
 * A Trade Show row or station card with swipe actions (the iOS Mail pattern): swipe right-to-left
 * for a red **Delete**, left-to-right for **Edit** (when offered). Actions need a tap — a full swipe
 * never deletes. VoiceOver users get the same actions from the rotor.
 */
export function SwipeableEntry({
  accessibilityName,
  onDelete,
  onEdit,
  onWillOpen,
  children,
}: SwipeableEntryProps): React.JSX.Element {
  const swipeable = useRef<SwipeableMethods | null>(null);

  const run = (action: () => void): void => {
    swipeable.current?.close();
    action();
  };

  return (
    <View
      accessible={false}
      accessibilityActions={[
        { name: 'delete', label: `${strings.common.delete} ${accessibilityName}` },
        ...(onEdit ? [{ name: 'edit', label: `${strings.common.edit} ${accessibilityName}` }] : []),
      ]}
      onAccessibilityAction={event => {
        if (event.nativeEvent.actionName === 'delete') {
          onDelete();
        } else if (event.nativeEvent.actionName === 'edit') {
          onEdit?.();
        }
      }}
    >
      <Swipeable
        ref={swipeable}
        friction={2}
        rightThreshold={sizes.swipeActionWidth / 2}
        leftThreshold={sizes.swipeActionWidth / 2}
        overshootRight={false}
        overshootLeft={false}
        onSwipeableWillOpen={() => {
          if (swipeable.current) {
            onWillOpen(swipeable.current);
          }
        }}
        renderRightActions={() => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${strings.common.delete} ${accessibilityName}`}
            onPress={() => run(onDelete)}
            style={({ pressed }) => [styles.action, styles.delete, pressed && styles.pressed]}
          >
            <Text style={styles.actionLabel}>{strings.common.delete}</Text>
          </Pressable>
        )}
        renderLeftActions={
          onEdit
            ? () => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${strings.common.edit} ${accessibilityName}`}
                  onPress={() => run(onEdit)}
                  style={({ pressed }) => [styles.action, styles.edit, pressed && styles.pressed]}
                >
                  <Text style={styles.actionLabel}>{strings.common.edit}</Text>
                </Pressable>
              )
            : undefined
        }
      >
        {children}
      </Swipeable>
    </View>
  );
}

const styles = StyleSheet.create({
  action: {
    width: sizes.swipeActionWidth,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
  },
  delete: { backgroundColor: colors.danger, marginLeft: spacing.md },
  edit: { backgroundColor: colors.starBlueDark, marginRight: spacing.md },
  pressed: { opacity: 0.8 },
  actionLabel: { color: colors.white, fontSize: fontSize.lg, fontWeight: fontWeight.semibold },
});
