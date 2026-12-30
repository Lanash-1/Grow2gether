import * as Haptics from 'expo-haptics';
import { Link } from 'expo-router';
import { CalendarCheck, ChevronDown, ChevronUp, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { Character } from '@/characters/character';
import type { CharacterKind, Mood } from '@/characters/types';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { IconButton } from '@/components/ui/icon-button';
import { ProgressRing } from '@/components/ui/progress-ring';
import { Screen } from '@/components/ui/screen';
import { useUserId } from '@/features/auth/session';
import { useCheckIn, useMyHabits, type MyHabit } from '@/features/habits/api';
import { CheckInSheet } from '@/features/habits/check-in-sheet';
import { HabitRow } from '@/features/habits/habit-row';
import { statusOn, type DayStatus } from '@/features/habits/schedule';
import { useToday } from '@/features/habits/use-today';
import { useMyProfile, useSyncTimezone, type Profile } from '@/features/profile/api';
import { addDays, formatDay, localHourIn, type LocalDate } from '@/lib/dates';
import { messageOf } from '@/lib/errors';
import { palette, space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** The hour from which open habits start to worry the character. */
const EVENING_HOUR = 20;

export default function TodayRoute() {
  const userId = useUserId();
  const { data: profile } = useMyProfile(userId);
  useSyncTimezone(profile);

  if (!userId || !profile) return <Screen title="Today" />;
  return <TodayScreen userId={userId} profile={profile} />;
}

type Entry = { habit: MyHabit; status: DayStatus };

function TodayScreen({ userId, profile }: { userId: string; profile: Profile }) {
  const theme = useTheme();
  const today = useToday(profile.timezone);
  const yesterday = addDays(today, -1);
  const habits = useMyHabits(userId, today);
  const checkIn = useCheckIn(today);

  const [sheet, setSheet] = useState<{ habitId: string; date: LocalDate } | null>(null);
  const [catchingUp, setCatchingUp] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const active = (habits.data ?? []).filter((habit) => !habit.archived_at);
  const entries: Entry[] = active.map((habit) => ({
    habit,
    status: statusOn(habit, habit.checkins, today),
  }));

  const todo = entries.filter((entry) => entry.status.due);
  const done = entries.filter((entry) => entry.status.done);
  // Weekly habits already met this week: not asked for today, but an extra is welcome.
  const extra = entries.filter(
    (entry) => !entry.status.due && !entry.status.done && entry.status.week,
  );
  const missed: Entry[] = active
    .map((habit) => ({ habit, status: statusOn(habit, habit.checkins, yesterday) }))
    .filter((entry) => entry.status.due);

  const expected = entries.filter((entry) => entry.status.expected).length;
  const allDone = expected > 0 && todo.length === 0;

  let mood: Mood = 'idle';
  if (allDone) mood = 'celebrating';
  else if (todo.length > 0 && localHourIn(profile.timezone) >= EVENING_HOUR) mood = 'worried';
  else if (missed.length > 0) mood = 'down';

  const headline =
    expected === 0
      ? 'Nothing due today'
      : allDone
        ? 'All done for today!'
        : `${done.length} of ${expected} done`;
  const cheer =
    expected === 0
      ? `${profile.character_name} is taking it easy.`
      : allDone
        ? `${profile.character_name} is proud of you.`
        : mood === 'worried'
          ? `${profile.character_name} is getting nervous. Still time!`
          : todo.length === 1
            ? 'One more to go.'
            : `${todo.length} to go. You have got this.`;

  const sheetHabit = sheet ? (active.find((habit) => habit.id === sheet.habitId) ?? null) : null;

  /** The round button: finish a check habit, or add one to a count habit. */
  function quickCheck(habit: MyHabit, date: LocalDate) {
    const existing = habit.checkins.find((c) => c.local_date === date);
    const value = (existing?.value ?? 0) + 1;
    setProblem(null);
    checkIn.mutate(
      // A check-in replaces what was recorded, so carry the note and photo over.
      { habit, date, value, note: existing?.note, photoPath: existing?.photo_path },
      {
        onError: (error) =>
          setProblem(messageOf(error, 'Could not save that check-in. Check your connection.')),
      },
    );
    if (Platform.OS !== 'web') {
      const finishes = habit.kind === 'check' || value >= (habit.target ?? 0);
      const buzz = finishes
        ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
        : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      buzz.catch(() => {});
    }
  }

  const rows = (list: Entry[], date: LocalDate) =>
    list.map(({ habit, status }) => (
      <HabitRow
        key={habit.id}
        habit={habit}
        status={status}
        checkin={habit.checkins.find((c) => c.local_date === date)}
        onCheck={() => quickCheck(habit, date)}
        onOpen={() => setSheet({ habitId: habit.id, date })}
      />
    ));

  return (
    <Screen
      title="Today"
      subtitle={formatDay(today)}
      action={
        <Link href="/habits/new" asChild>
          <IconButton
            label="Add a habit"
            icon={<Plus size={24} color={theme.text} strokeWidth={2.5} />}
          />
        </Link>
      }>
      {habits.isPending ? null : habits.isError ? (
        <Card>
          <View style={styles.problem}>
            <AppText variant="body" soft center>
              {messageOf(habits.error, 'Could not load your habits.')}
            </AppText>
            <Button label="Try again" tone="plain" center onPress={() => habits.refetch()} />
          </View>
        </Card>
      ) : active.length === 0 ? (
        <EmptyState
          tone="leaf"
          icon={<CalendarCheck size={30} color={theme.onAccent} strokeWidth={2.5} />}
          title="No habits yet"
          body="Add the first thing you want to keep up. It will show up here each day it is due, ready to check off."
          action={
            <Link href="/habits/new" asChild>
              <Button label="Add a habit" />
            </Link>
          }
        />
      ) : (
        <>
          <Card tone={allDone ? 'leaf' : undefined}>
            <View style={styles.hero}>
              <Character
                kind={profile.character_kind as CharacterKind}
                color={profile.character_color as AccentName}
                mood={mood}
                size={104}
                label={`${profile.character_name}, ${mood.replace('_', ' ')}`}
              />
              <View style={styles.heroText}>
                <AppText variant="heading" color={allDone ? theme.onAccent : undefined}>
                  {headline}
                </AppText>
                <AppText variant="small" soft={!allDone} color={allDone ? theme.onAccent : undefined}>
                  {cheer}
                </AppText>
              </View>
              {expected > 0 ? (
                <ProgressRing
                  progress={done.length / expected}
                  size={64}
                  thickness={9}
                  tone={allDone ? 'sun' : 'leaf'}
                  label={`${done.length} of ${expected} habits done today`}>
                  <AppText variant="label" color={allDone ? theme.onAccent : undefined}>
                    {done.length}/{expected}
                  </AppText>
                </ProgressRing>
              ) : null}
            </View>
          </Card>

          {problem ? (
            <AppText variant="small" center color={palette.coralDeep} accessibilityRole="alert">
              {problem}
            </AppText>
          ) : null}

          {todo.length > 0 ? (
            <View style={styles.section}>
              <AppText variant="label" soft accessibilityRole="header">
                TO DO
              </AppText>
              {rows(todo, today)}
            </View>
          ) : null}

          {done.length > 0 ? (
            <View style={styles.section}>
              <AppText variant="label" soft accessibilityRole="header">
                DONE
              </AppText>
              {rows(done, today)}
            </View>
          ) : null}

          {extra.length > 0 ? (
            <View style={styles.section}>
              <AppText variant="label" soft accessibilityRole="header">
                MET FOR THE WEEK
              </AppText>
              {rows(extra, today)}
            </View>
          ) : null}

          {missed.length > 0 ? (
            <View style={styles.section}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: catchingUp }}
                accessibilityLabel={`Yesterday: ${missed.length} unfinished. ${catchingUp ? 'Hide' : 'Catch up'}`}
                onPress={() => setCatchingUp(!catchingUp)}
                style={styles.catchUp}>
                <AppText variant="label" soft style={styles.catchUpText}>
                  YESTERDAY · {missed.length} UNFINISHED
                </AppText>
                <AppText variant="label">{catchingUp ? 'Hide' : 'Catch up'}</AppText>
                {catchingUp ? (
                  <ChevronUp size={18} color={theme.text} strokeWidth={2.5} />
                ) : (
                  <ChevronDown size={18} color={theme.text} strokeWidth={2.5} />
                )}
              </Pressable>
              {catchingUp ? (
                <>
                  <AppText variant="small" soft>
                    Did one of these and forgot to tap? Check it in now and it will be marked as added late.
                  </AppText>
                  {rows(missed, yesterday)}
                </>
              ) : null}
            </View>
          ) : null}

          <Link href="/habits" asChild>
            <Button label="Manage habits" tone="plain" center />
          </Link>
        </>
      )}

      <CheckInSheet
        habit={sheetHabit}
        date={sheet?.date ?? today}
        today={today}
        timezone={profile.timezone}
        onClose={() => setSheet(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  problem: {
    gap: space.md,
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  heroText: {
    flex: 1,
    gap: 2,
  },
  section: {
    gap: space.sm,
  },
  catchUp: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: 44,
  },
  catchUpText: {
    flex: 1,
  },
});
