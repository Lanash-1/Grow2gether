import { useLocalSearchParams, useRouter } from 'expo-router';

import { Screen } from '@/components/ui/screen';
import { useSaveHabit } from '@/features/habits/api';
import { HabitForm } from '@/features/habits/habit-form';
import { messageOf } from '@/lib/errors';

export default function NewHabitScreen() {
  const router = useRouter();
  // Opened from the habit list or from Today; back returns to whichever it was.
  const { from } = useLocalSearchParams<{ from?: string }>();
  const parent = from === 'habits' ? '/habits' : '/';
  const save = useSaveHabit();

  return (
    <Screen title="New habit" subtitle="Something you want to keep up." back={parent}>
      <HabitForm
        submitLabel={save.isPending ? 'Adding...' : 'Add habit'}
        busy={save.isPending}
        error={save.isError ? messageOf(save.error, 'Could not add the habit. Try again.') : null}
        onSubmit={(input) => save.mutate(input, { onSuccess: () => router.dismissTo(parent) })}
      />
    </Screen>
  );
}
