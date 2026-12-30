import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { accents, palette, space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import type { CalendarDay, DayCell } from './streaks';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ROW_LABELS = ['M', '', 'W', '', 'F', '', 'S'];
const GAP = 3;

export type HabitCalendarProps = {
  /** Columns of seven days, Monday first, oldest week first. */
  weeks: CalendarDay[][];
  tone: AccentName;
};

/** A grid of recent weeks, one square per day, colored by how the day went. */
export function HabitCalendar({ weeks, tone }: HabitCalendarProps) {
  const theme = useTheme();
  const accent = accents[tone] ?? accents.leaf;
  const days = weeks.flat();
  const doneCount = days.filter((day) => day.cell === 'done').length;
  const missedCount = days.filter((day) => day.cell === 'missed').length;

  const styleFor = (cell: DayCell) => {
    switch (cell) {
      case 'done':
        return { backgroundColor: accent.face, borderColor: theme.outline, borderWidth: 1.5 };
      case 'partial':
        return { backgroundColor: accent.face, opacity: 0.45 };
      case 'missed':
        return { backgroundColor: palette.coral, opacity: 0.4 };
      case 'open':
        return { backgroundColor: theme.surface, borderColor: theme.text, borderWidth: 1.5 };
      case 'off':
        return { backgroundColor: theme.surfaceAlt, opacity: 0.35 };
      default:
        return { backgroundColor: 'transparent' };
    }
  };

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`The last ${weeks.length} weeks: ${doneCount} days done, ${missedCount} missed.`}
      style={styles.root}>
      <View style={styles.grid}>
        <View style={styles.labels}>
          <View style={styles.monthRow} />
          {ROW_LABELS.map((label, row) => (
            <View key={row} style={styles.labelCell}>
              <AppText variant="small" soft style={styles.tiny}>
                {label}
              </AppText>
            </View>
          ))}
        </View>
        {weeks.map((week, index) => {
          // Name a month above the first week that starts in it.
          const month = Number(week[0].date.slice(5, 7));
          const previous = index > 0 ? Number(weeks[index - 1][0].date.slice(5, 7)) : null;
          return (
            <View key={week[0].date} style={styles.column}>
              <View style={styles.monthRow}>
                {month !== previous ? (
                  <AppText variant="small" soft numberOfLines={1} style={[styles.tiny, styles.month]}>
                    {MONTHS[month - 1]}
                  </AppText>
                ) : null}
              </View>
              {week.map((day) => (
                <View key={day.date} style={[styles.cell, styleFor(day.cell)]} />
              ))}
            </View>
          );
        })}
      </View>

      <View style={styles.legend}>
        <LegendItem label="Done" style={styleFor('done')} />
        <LegendItem label="Partly" style={styleFor('partial')} />
        <LegendItem label="Missed" style={styleFor('missed')} />
        <LegendItem label="Day off" style={styleFor('off')} />
      </View>
    </View>
  );
}

function LegendItem({ label, style }: { label: string; style: object }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendSwatch, style]} />
      <AppText variant="small" soft style={styles.tiny}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: space.md,
  },
  grid: {
    flexDirection: 'row',
    gap: GAP,
    // Keeps the squares small on wide screens.
    maxWidth: 480,
  },
  labels: {
    width: 14,
    gap: GAP,
  },
  labelCell: {
    flex: 1,
    justifyContent: 'center',
  },
  column: {
    flex: 1,
    gap: GAP,
  },
  monthRow: {
    height: 16,
  },
  month: {
    // Wider than its column, so it may run over the next ones.
    position: 'absolute',
    left: 0,
    width: 40,
  },
  cell: {
    aspectRatio: 1,
    borderRadius: 4,
  },
  tiny: {
    fontSize: 11,
    lineHeight: 14,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.md,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  legendSwatch: {
    width: 12,
    height: 12,
    borderRadius: 3,
  },
});
