import { StyleSheet } from 'react-native';
import { colors, fontSize, fontWeight, spacing } from './theme';

/** Shared layout styles reused by several screens. */
export const appStyles = StyleSheet.create({
  fill: { flex: 1 },
  brandScreen: { flex: 1, backgroundColor: colors.starBlue },
  whiteScreen: { flex: 1, backgroundColor: colors.background },
  brandTitle: {
    color: colors.white,
    fontSize: fontSize.largeTitle,
    fontWeight: fontWeight.semibold,
    marginHorizontal: spacing.xxl,
    marginTop: spacing.md,
    marginBottom: spacing.lg,
  },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
