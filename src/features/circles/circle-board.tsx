import { Link } from 'expo-router';
import { BellRing, Check, Minus } from 'lucide-react-native';
import { useState } from 'react';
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
import { nudgeMark, useSentNudges } from '@/features/nudges/api';
import { NudgeSheet, type NudgeTarget } from '@/features/nudges/nudge-sheet';
import { deviceTimezone } from '@/features/profile/api';
import { localDateIn } from '@/lib/dates';
import { useJustRose } from '@/lib/use-just-rose';
import { border, palette, radius, space, type AccentName } from '@/theme/tokens';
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
  const entries = memberDays(circle, habits, userId);
  const myToday = entries.find((entry) => entry.member.user_id === userId)?.today;
  const { data: sentNudges } = useSentNudges(userId, myToday ?? localDateIn(deviceTimezone()));
  const [nudging, setNudging] = useState<NudgeTarget | null>(null);
  // The person's own buddy cheers for a moment after they nudge someone.
  const cheering = useJustRose(sentNudges ? sentNudges.size : null, 3200);

  return (
    <View style={styles.board}>
      {entries.map((entry) => (
        <MemberCard
          key={entry.member.user_id}
          entry={entry}
          circleId={circle.id}
          isMe={entry.member.user_id === userId}
          cheering={cheering && entry.member.user_id === userId}
          sentNudges={sentNudges}
          onNudge={setNudging}
        />
      ))}
      <NudgeSheet target={nudging} onClose={() => setNudging(null)} />
    </View>
  );
}

type MemberCardProps = {
  entry: MemberDay;
  circleId: string;
  isMe: boolean;
  /** Shows the buddy cheering, whatever its day looks like. */
  cheering: boolean;
  /** Marks of the nudges the signed-in person already sent; undefined while loading. */
  sentNudges: ReadonlySet<string> | undefined;
  onNudge: (target: NudgeTarget) => void;
};

function MemberCard({ entry, circleId, isMe, cheering, sentNudges, onNudge }: MemberCardProps) {
  const theme = useTheme();
  const { member, day } = entry;
  const { profile } = member;
  const mood = cheering ? 'cheering' : day.mood;

  return (
    <Card>
      <View style={styles.member}>
        <View style={styles.header}>
          <Character
            kind={profile.character_kind as CharacterKind}
            color={profile.character_color as AccentName}
            mood={mood}
            size={60}
            label={profile.character_name}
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
              <HabitLine
                key={item.habit.id}
                item={item}
                circleId={circleId}
                // Someone else's habit that is still open today can be nudged, once.
                nudge={
                  isMe || !item.status.due || !sentNudges
                    ? undefined
                    : {
                        sent: sentNudges.has(nudgeMark(item.habit.id, entry.today)),
                        onPress: () =>
                          onNudge({
                            habit: item.habit,
                            name: profile.display_name,
                            circleId,
                          }),
                      }
                }
              />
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

type HabitLineProps = {
  item: DayEntry<HabitWithProgress>;
  circleId: string;
  nudge?: { sent: boolean; onPress: () => void };
};

function HabitLine({ item, circleId, nudge }: HabitLineProps) {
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
    <View style={styles.lineRow}>
      <View style={styles.lineLink}>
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
      </View>
      {nudge ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            nudge.sent ? `You nudged them about ${habit.title} today` : `Nudge about ${habit.title}`
          }
          accessibilityState={{ disabled: nudge.sent }}
          disabled={nudge.sent}
          onPress={nudge.onPress}
          hitSlop={6}
          style={({ pressed }) => [
            styles.nudge,
            {
              borderColor: theme.outline,
              backgroundColor: nudge.sent ? theme.surfaceAlt : palette.sun,
              opacity: pressed ? 0.7 : 1,
            },
          ]}>
          {nudge.sent ? (
            <Check size={14} color={theme.textSoft} strokeWidth={3} />
          ) : (
            <BellRing size={14} color={theme.onAccent} strokeWidth={2.5} />
          )}
          <AppText variant="tiny" color={nudge.sent ? theme.textSoft : theme.onAccent}>
            {nudge.sent ? 'Nudged' : 'Nudge'}
          </AppText>
        </Pressable>
      ) : null}
    </View>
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
  lineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  lineLink: {
    flex: 1,
  },
  nudge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    height: 32,
    paddingHorizontal: space.sm,
    borderRadius: radius.pill,
    borderWidth: border.width,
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
