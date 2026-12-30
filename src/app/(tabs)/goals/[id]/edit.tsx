import { useLocalSearchParams, useRouter, type Href } from 'expo-router';

import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { useUserId } from '@/features/auth/session';
import { toGoalInput, useMyGoals, useSaveGoal } from '@/features/goals/api';
import { GoalForm } from '@/features/goals/goal-form';
import { useToday } from '@/features/habits/use-today';
import { deviceTimezone } from '@/features/profile/api';
import { messageOf } from '@/lib/errors';

export default function EditGoalScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const userId = useUserId();
  const today = useToday(deviceTimezone());
  const goals = useMyGoals(userId);
  const save = useSaveGoal(id);

  const goal = goals.data?.find((item) => item.id === id);
  const parent: Href = { pathname: '/goals/[id]', params: { id } };

  if (!goal) {
    return (
      <Screen title="Edit goal" back={parent}>
        {goals.isPending ? null : (
          <Card>
            <AppText variant="body" soft center>
              {goals.isError
                ? messageOf(goals.error, 'Could not load this goal.')
                : 'This goal no longer exists.'}
            </AppText>
          </Card>
        )}
      </Screen>
    );
  }

  return (
    <Screen title="Edit goal" back={parent}>
      <GoalForm
        // Remount if another device changes the goal while this screen is open.
        key={goal.updated_at}
        initial={toGoalInput(goal)}
        editing
        // A deadline already set stays selectable even once it has passed.
        today={goal.deadline && goal.deadline < today ? goal.deadline : today}
        submitLabel={save.isPending ? 'Saving...' : 'Save changes'}
        busy={save.isPending}
        error={save.isError ? messageOf(save.error, 'Could not save your changes. Try again.') : null}
        onSubmit={(input) => save.mutate(input, { onSuccess: () => router.dismissTo(parent) })}
      />
    </Screen>
  );
}
