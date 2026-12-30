import { useRouter } from 'expo-router';

import { Screen } from '@/components/ui/screen';
import { useSaveGoal } from '@/features/goals/api';
import { GoalForm } from '@/features/goals/goal-form';
import { useToday } from '@/features/habits/use-today';
import { deviceTimezone } from '@/features/profile/api';
import { messageOf } from '@/lib/errors';

export default function NewGoalScreen() {
  const router = useRouter();
  const today = useToday(deviceTimezone());
  const save = useSaveGoal();

  return (
    <Screen title="New goal" subtitle="Something bigger to work toward." back="/goals">
      <GoalForm
        today={today}
        submitLabel={save.isPending ? 'Adding...' : 'Add goal'}
        busy={save.isPending}
        error={save.isError ? messageOf(save.error, 'Could not add the goal. Try again.') : null}
        onSubmit={(input) => save.mutate(input, { onSuccess: () => router.dismissTo('/goals') })}
      />
    </Screen>
  );
}
