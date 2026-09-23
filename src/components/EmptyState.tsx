import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, fontWeight, spacing } from '../theme/theme';

export interface EmptyStateProps {
  title: string;
  message?: string;
}

/** Centered title + message on the brand background (e.g. "No Items"). */
export function EmptyState({ title, message }: EmptyStateProps): React.JSX.Element {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{title}</Text>
      {message ? <Text style={styles.message}>{message}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xxl },
  title: {
    color: colors.offWhite,
    fontSize: fontSize.title3,
    fontWeight: fontWeight.medium,
    marginBottom: spacing.xs,
  },
  message: { color: colors.white, fontSize: fontSize.lg, textAlign: 'center' },
});
