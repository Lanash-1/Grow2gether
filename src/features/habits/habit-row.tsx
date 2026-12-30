import { Camera, Check, StickyNote } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { accents, border, palette, space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import type { Checkin, Habit } from './api';
import { describeSchedule, formatAmount, type DayStatus } from './schedule';
import { StreakBadge } from './streak-badge';
import { streakUnit } from './streaks';

export type HabitRowProps = {
  habit: Habit;
  status: DayStatus;
  /** The check-in for the day being shown, if there is one. */
  checkin?: Checkin;
  /** The habit's live streak; shown from two up. */
  streak?: number;
  /** Tapping the round button: complete a check habit, or add one to a count habit. */
  onCheck: () => void;
  /** Tapping the rest of the row: open the check-in sheet. */
  onOpen: () => void;
};

/** One habit on the Today screen, with its one-tap check-in button. */
export function HabitRow({ habit, status, checkin, streak = 0, onCheck, onOpen }: HabitRowProps) {
  const theme = useTheme();
  const accent = accents[habit.color as AccentName] ?? accents.leaf;
  const pop = useSharedValue(1);

  // A small bounce when the habit becomes done.
  useEffect(() => {
    if (status.done) {
      pop.set(withSequence(withTiming(1.25, { duration: 110 }), withSpring(1, { damping: 9 })));
    }
  }, [status.done, pop]);
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() }] }));

  let detail = describeSchedule(habit);
  if (habit.kind === 'count') {
    const unit = habit.unit ? ` ${habit.unit}` : '';
    detail = `${formatAmount(status.value)} of ${formatAmount(habit.target ?? 0)}${unit}`;
  } else if (status.week) {
    detail = `${status.week.done} of ${status.week.target} this week`;
  }
  if (checkin?.backfilled) detail += ' · added late';

  const buttonLabel = status.done
    ? `${habit.title}: done. Open details`
    : habit.kind === 'count'
      ? `Add one to ${habit.title}`
      : `Mark ${habit.title} done`;

  return (
    <Card>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${habit.title}, ${detail}. Open details`}
          onPress={onOpen}
          style={({ pressed }) => [styles.main, { opacity: pressed ? 0.7 : 1 }]}>
          <View style={[styles.badge, { backgroundColor: accent.face, borderColor: theme.outline }]}>
            <Text style={styles.emoji} allowFontScaling={false}>
              {habit.emoji}
            </Text>
          </View>
          <View style={styles.text}>
            <View style={styles.title}>
              <AppText variant="bodyBold" numberOfLines={2} style={styles.shrink}>
                {habit.title}
              </AppText>
              <StreakBadge count={streak} unit={streakUnit(habit, streak)} />
            </View>
            <View style={styles.detail}>
              <AppText variant="small" soft numberOfLines={1} style={styles.shrink}>
                {detail}
              </AppText>
              {checkin?.note ? <StickyNote size={14} color={theme.textSoft} strokeWidth={2.5} /> : null}
              {checkin?.photo_path ? <Camera size={14} color={theme.textSoft} strokeWidth={2.5} /> : null}
            </View>
          </View>
        </Pressable>

        <Animated.View style={popStyle}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={buttonLabel}
            onPress={status.done ? onOpen : onCheck}
            hitSlop={8}
            style={({ pressed }) => [
              styles.check,
              {
                borderColor: theme.outline,
                backgroundColor: status.done
                  ? palette.leaf
                  : pressed
                    ? theme.surfaceAlt
                    : theme.surface,
              },
            ]}>
            {status.done ? (
              <Check size={28} color={theme.onAccent} strokeWidth={3.5} />
            ) : habit.kind === 'count' ? (
              <AppText variant="heading">+1</AppText>
            ) : null}
          </Pressable>
        </Animated.View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  badge: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    borderWidth: border.width,
  },
  emoji: {
    fontSize: 24,
    lineHeight: 32,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  title: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  detail: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  shrink: {
    flexShrink: 1,
  },
  check: {
    width: 54,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 27,
    borderWidth: 3,
  },
});
