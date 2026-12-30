import { Link } from 'expo-router';
import { Plus, Target } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { IconButton } from '@/components/ui/icon-button';
import { Screen } from '@/components/ui/screen';
import { useUserId } from '@/features/auth/session';
import { useMyGoals, type GoalWithParts } from '@/features/goals/api';
import { GoalCard } from '@/features/goals/goal-card';
import { useToday } from '@/features/habits/use-today';
import { deviceTimezone } from '@/features/profile/api';
import type { LocalDate } from '@/lib/dates';
import { messageOf } from '@/lib/errors';
import { space } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export default function GoalsScreen() {
  const theme = useTheme();
  const userId = useUserId();
  const today = useToday(deviceTimezone());
  const goals = useMyGoals(userId);

  const all = goals.data ?? [];
  const active = all.filter((goal) => goal.status === 'active');
  // The latest achievement first.
  const achieved = all
    .filter((goal) => goal.status === 'achieved')
    .sort((a, b) => (b.achieved_at ?? '').localeCompare(a.achieved_at ?? ''));
  const dropped = all.filter((goal) => goal.status === 'abandoned');

  return (
    <Screen
      title="Goals"
      subtitle="The bigger things you are working toward."
      action={
        <Link href="/goals/new" asChild>
          <IconButton
            label="Add a goal"
            icon={<Plus size={24} color={theme.text} strokeWidth={2.5} />}
          />
        </Link>
      }>
      {goals.isPending ? null : goals.isLoadingError ? (
        <Card>
          <View style={styles.problem}>
            <AppText variant="body" soft center>
              {messageOf(goals.error, 'Could not load your goals.')}
            </AppText>
            <Button label="Try again" tone="plain" center onPress={() => goals.refetch()} />
          </View>
        </Card>
      ) : all.length === 0 ? (
        <EmptyState
          tone="sun"
          icon={<Target size={30} color={theme.onAccent} strokeWidth={2.5} />}
          title="No goals yet"
          body="Set a target with a number or a list of milestones, and track it over weeks or months."
          action={
            <Link href="/goals/new" asChild>
              <Button label="Set a goal" tone="sun" />
            </Link>
          }
        />
      ) : (
        <>
          {active.length === 0 ? (
            <Card>
              <AppText variant="body" soft center>
                Nothing in progress. Tap the plus to set your next goal.
              </AppText>
            </Card>
          ) : (
            <Section goals={active} today={today} />
          )}
          <Section title="Achieved" goals={achieved} today={today} />
          <Section title="Dropped" goals={dropped} today={today} />
        </>
      )}
    </Screen>
  );
}

function Section({
  title,
  goals,
  today,
}: {
  title?: string;
  goals: GoalWithParts[];
  today: LocalDate;
}) {
  if (goals.length === 0) return null;
  return (
    <View style={styles.section}>
      {title ? (
        <AppText variant="label" soft accessibilityRole="header">
          {title.toUpperCase()}
        </AppText>
      ) : null}
      {goals.map((goal) => (
        <GoalCard key={goal.id} goal={goal} today={today} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  problem: {
    gap: space.md,
  },
  section: {
    gap: space.md,
  },
});
