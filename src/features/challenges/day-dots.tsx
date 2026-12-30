import { StyleSheet, View } from 'react-native';

import type { CalendarDay } from '@/features/habits/streaks';
import { accents, palette, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export type DayDotsProps = {
  /** Consecutive days, oldest first. Days outside the challenge are left out. */
  days: CalendarDay[];
  tone: AccentName;
};

/** A short run of days as squares, colored like a habit's calendar. */
export function DayDots({ days, tone }: DayDotsProps) {
  const theme = useTheme();
  const accent = accents[tone] ?? accents.leaf;
  const shown = days.filter((day) => day.cell !== 'outside');
  if (shown.length === 0) return null;

  const done = shown.filter((day) => day.cell === 'done').length;
  const missed = shown.filter((day) => day.cell === 'missed').length;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`The last ${shown.length} days: ${done} done, ${missed} missed.`}
      style={styles.row}>
      {shown.map((day) => {
        let look: object;
        switch (day.cell) {
          case 'done':
            look = { backgroundColor: accent.face, borderColor: theme.outline, borderWidth: 1.5 };
            break;
          case 'partial':
            look = { backgroundColor: accent.face, opacity: 0.45 };
            break;
          case 'missed':
            look = { backgroundColor: palette.coral, opacity: 0.4 };
            break;
          case 'open':
            look = { backgroundColor: theme.surface, borderColor: theme.text, borderWidth: 1.5 };
            break;
          case 'off':
            look = { backgroundColor: theme.surfaceAlt, opacity: 0.35 };
            break;
          default:
            look = {};
        }
        return <View key={day.date} style={[styles.dot, look]} />;
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 4,
  },
  dot: {
    width: 18,
    height: 18,
    borderRadius: 5,
  },
});
