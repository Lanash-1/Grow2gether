import { Link } from 'expo-router';
import { Check, Minus } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Character } from '@/characters/character';
import type { CharacterKind } from '@/characters/types';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Pill } from '@/components/ui/pill';
import { ProgressRing } from '@/components/ui/progress-ring';
import type { HabitWithProgress } from '@/features/habits/api';
import type { DayEntry } from '@/features/habits/day';
import { formatAmount } from '@/features/habits/schedule';
import { StreakBadge } from '@/features/habits/streak-badge';
import { streakUnit } from '@/features/habits/streaks';
import { border, palette, space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import type { CircleWithMembers } from './api';
import { describeDay, memberDays, type MemberDay } from './board';

export type CircleBoardProps = {
  circle: CircleWithMembers;
  /** Habits shared with the person's circles; those of other circles are ignored. */
  habits: readonly HabitWithProgress[];
  userId: string | undefined;
};

/** Everyone in a circle with the habits they share there, marked done or still open today. */
export function CircleBoard({ circle, habits, userId }: CircleBoardProps) {
  return (
    <View style={styles.board}>
      {memberDays(circle, habits, userId).map((entry) => (
        <MemberCard
          key={entry.member.user_id}
          entry={entry}
          circleId={circle.id}
          isMe={entry.member.user_id === userId}
        />
      ))}
    </View>
  );
}

function MemberCard({ entry, circleId, isMe }: { entry: MemberDay; circleId: string; isMe: boolean }) {
  const theme = useTheme();
  const { member, day } = entry;
  const { profile } = member;

  return (
    <Card>
      <View style={styles.member}>
        <View style={styles.header}>
          <Character
            kind={profile.character_kind as CharacterKind}
            color={profile.character_color as AccentName}
            mood={day.mood}
            size={60}
            label={`${profile.character_name}, ${day.mood.replace('_', ' ')}`}
          />
          <View style={styles.headerText}>
            <View style={styles.name}>
              <AppText variant="bodyBold" numberOfLines={1} style={styles.shrink}>
                {profile.display_name}
              </AppText>
              {isMe ? <Pill label="You" /> : null}
            </View>
            <AppText variant="small" soft numberOfLines={1}>
              {describeDay(entry)}
            </AppText>
          </View>
          {day.expected > 0 ? (
            <ProgressRing
              progress={day.done.length / day.expected}
              size={46}
              thickness={7}
              tone={day.allDone ? 'sun' : 'leaf'}
              label={`${day.done.length} of ${day.expected} habits done today`}>
              <AppText variant="label" style={styles.ringText}>
                {day.done.length}/{day.expected}
              </AppText>
            </ProgressRing>
          ) : null}
        </View>

        {day.entries.length > 0 ? (
          <View style={[styles.habits, { borderTopColor: theme.surfaceAlt }]}>
            {day.entries.map((item) => (
              <HabitLine key={item.habit.id} item={item} circleId={circleId} />
            ))}
          </View>
        ) : isMe ? (
          <View style={styles.hint}>
            <AppText variant="small" soft>
              Share a habit with this circle and the others can cheer you on.
            </AppText>
            <Link href="/habits" asChild>
              <Button label="Choose habits to share" tone="plain" />
            </Link>
          </View>
        ) : null}
      </View>
    </Card>
  );
}

function HabitLine({ item, circleId }: { item: DayEntry<HabitWithProgress>; circleId: string }) {
  const theme = useTheme();
  const { habit, status, streak } = item;

  let state: string;
  let mark;
  if (status.done) {
    state = 'done';
    mark = (
      <View style={[styles.mark, { backgroundColor: palette.leaf, borderColor: theme.outline }]}>
        <Check size={16} color={theme.onAccent} strokeWidth={3.5} />
      </View>
    );
  } else if (status.due && habit.kind === 'count' && status.value > 0) {
    state = `${formatAmount(status.value)} of ${formatAmount(habit.target ?? 0)} so far`;
    mark = (
      <AppText variant="label" soft>
        {formatAmount(status.value)}/{formatAmount(habit.target ?? 0)}
      </AppText>
    );
  } else if (status.due) {
    state = 'not done yet';
    mark = <View style={[styles.mark, { borderColor: theme.outline, backgroundColor: theme.surface }]} />;
  } else {
    state = 'not due today';
    mark = (
      <View style={styles.mark}>
        <Minus size={16} color={theme.textSoft} strokeWidth={2.5} />
      </View>
    );
  }

  return (
    <Link href={`/circles/${circleId}/habits/${habit.id}`} asChild>
      {/* The layout sits on an inner view: a link replaces its child's own style. */}
      <Pressable accessibilityRole="link" accessibilityLabel={`${habit.title}, ${state}`}>
        {({ pressed }) => (
          <View style={[styles.line, { opacity: pressed ? 0.6 : 1 }]}>
            <Text style={styles.emoji} allowFontScaling={false}>
              {habit.emoji}
            </Text>
            <AppText variant="body" numberOfLines={1} style={styles.lineTitle}>
              {habit.title}
            </AppText>
            <StreakBadge count={streak} unit={streakUnit(habit, streak)} />
            <View style={styles.markSlot}>{mark}</View>
          </View>
        )}
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  board: {
    gap: space.md,
  },
  member: {
    gap: space.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  name: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  shrink: {
    flexShrink: 1,
  },
  ringText: {
    fontSize: 12,
    lineHeight: 16,
  },
  habits: {
    paddingTop: space.sm,
    borderTopWidth: border.width,
  },
  hint: {
    alignItems: 'flex-start',
    gap: space.sm,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 44,
  },
  emoji: {
    width: 28,
    fontSize: 20,
    lineHeight: 28,
    textAlign: 'center',
  },
  lineTitle: {
    flex: 1,
  },
  markSlot: {
    minWidth: 44,
    alignItems: 'flex-end',
  },
  mark: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    borderWidth: border.width,
    borderColor: 'transparent',
  },
});
