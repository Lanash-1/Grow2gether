import { Flame } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { border, palette, radius } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export type StreakBadgeProps = {
  /** Length of the live streak. */
  count: number;
  /** What is being counted, for screen readers: `days` or `weeks`. */
  unit: string;
};

/** A flame with the length of a live streak. Draws nothing for a streak under two. */
export function StreakBadge({ count, unit }: StreakBadgeProps) {
  const theme = useTheme();
  if (count < 2) return null;
  return (
    <View
      accessible
      accessibilityLabel={`${count} ${unit} streak`}
      style={[styles.root, { backgroundColor: palette.sun, borderColor: theme.outline }]}>
      <Flame size={13} color={theme.onAccent} fill={palette.coral} strokeWidth={2.5} />
      <AppText variant="label" color={theme.onAccent} style={styles.count}>
        {count}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    height: 24,
    paddingHorizontal: 7,
    borderRadius: radius.pill,
    borderWidth: border.width,
  },
  count: {
    fontSize: 13,
    lineHeight: 18,
  },
});
