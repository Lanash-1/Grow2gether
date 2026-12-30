import { Link } from 'expo-router';
import { ChevronRight, ListChecks } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { useUserId } from '@/features/auth/session';
import { useMyHabits, useSetHabitArchived, type MyHabit } from '@/features/habits/api';
import { describeSchedule, formatAmount } from '@/features/habits/schedule';
import { useToday } from '@/features/habits/use-today';
import { deviceTimezone } from '@/features/profile/api';
import { messageOf } from '@/lib/errors';
import { accents, border, palette, space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

function summary(habit: MyHabit): string {
  const parts = [describeSchedule(habit)];
  if (habit.kind === 'count') {
    parts.push(`${formatAmount(habit.target ?? 0)}${habit.unit ? ` ${habit.unit}` : ''} a day`);
  }
  const shared = habit.shares.length;
  parts.push(shared === 0 ? 'Private' : `Shared with ${shared} ${shared === 1 ? 'circle' : 'circles'}`);
  return parts.join(' · ');
}

export default function HabitsScreen() {
  const theme = useTheme();
  const userId = useUserId();
  // The date only picks the same cached list the Today screen uses.
  const today = useToday(deviceTimezone());
  const habits = useMyHabits(userId, today);
  const setArchived = useSetHabitArchived();
  const [problem, setProblem] = useState<string | null>(null);

  const all = habits.data ?? [];
  const active = all.filter((habit) => !habit.archived_at);
  const archived = all.filter((habit) => habit.archived_at);

  return (
    <Screen title="Habits" subtitle="Everything you are keeping up." back="/">
      <Link href="/habits/new?from=habits" asChild>
        <Button label="New habit" />
      </Link>

      {habits.isPending ? null : habits.isError ? (
        <Card>
          <View style={styles.problem}>
            <AppText variant="body" soft center>
              {messageOf(habits.error, 'Could not load your habits.')}
            </AppText>
            <Button label="Try again" tone="plain" center onPress={() => habits.refetch()} />
          </View>
        </Card>
      ) : all.length === 0 ? (
        <EmptyState
          tone="leaf"
          icon={<ListChecks size={30} color={theme.onAccent} strokeWidth={2.5} />}
          title="No habits yet"
          body="A habit can be a simple yes or no each day, or an amount to reach, on the days you choose."
        />
      ) : (
        <>
          <View style={styles.list}>
            {active.map((habit) => (
              <Link key={habit.id} href={`/habits/${habit.id}/edit`} asChild>
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={`${habit.title}, ${summary(habit)}. Edit`}
                  style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
                  <Card>
                    <View style={styles.row}>
                      <HabitBadge habit={habit} />
                      <View style={styles.text}>
                        <AppText variant="bodyBold" numberOfLines={2}>
                          {habit.title}
                        </AppText>
                        <AppText variant="small" soft>
                          {summary(habit)}
                        </AppText>
                      </View>
                      <ChevronRight size={22} color={theme.textSoft} strokeWidth={2.5} />
                    </View>
                  </Card>
                </Pressable>
              </Link>
            ))}
          </View>

          {archived.length > 0 ? (
            <View style={styles.list}>
              <AppText variant="label" soft accessibilityRole="header">
                ARCHIVED
              </AppText>
              {problem ? (
                <AppText variant="small" color={palette.coralDeep} accessibilityRole="alert">
                  {problem}
                </AppText>
              ) : null}
              {archived.map((habit) => (
                <Card key={habit.id} flat>
                  <View style={styles.row}>
                    <HabitBadge habit={habit} />
                    <View style={styles.text}>
                      <AppText variant="bodyBold" numberOfLines={2}>
                        {habit.title}
                      </AppText>
                      <AppText variant="small" soft>
                        {describeSchedule(habit)}
                      </AppText>
                    </View>
                    <Button
                      label="Restore"
                      tone="plain"
                      accessibilityLabel={`Restore ${habit.title}`}
                      disabled={setArchived.isPending}
                      onPress={() => {
                        setProblem(null);
                        setArchived.mutate(
                          { habitId: habit.id, archived: false },
                          { onError: (error) => setProblem(messageOf(error, 'Could not restore that habit.')) },
                        );
                      }}
                    />
                  </View>
                </Card>
              ))}
            </View>
          ) : null}
        </>
      )}
    </Screen>
  );
}

function HabitBadge({ habit }: { habit: MyHabit }) {
  const theme = useTheme();
  const accent = accents[habit.color as AccentName] ?? accents.leaf;
  return (
    <View style={[styles.badge, { backgroundColor: accent.face, borderColor: theme.outline }]}>
      <Text style={styles.emoji} allowFontScaling={false}>
        {habit.emoji}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  problem: {
    gap: space.md,
  },
  list: {
    gap: space.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  badge: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    borderWidth: border.width,
  },
  emoji: {
    fontSize: 22,
    lineHeight: 30,
  },
});
