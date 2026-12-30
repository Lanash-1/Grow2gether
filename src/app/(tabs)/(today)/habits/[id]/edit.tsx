import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Screen } from '@/components/ui/screen';
import { useUserId } from '@/features/auth/session';
import { useChallenge } from '@/features/challenges/api';
import { challengeState } from '@/features/challenges/board';
import { toHabitInput, useMyHabits, useSaveHabit, useSetHabitArchived } from '@/features/habits/api';
import { HabitForm } from '@/features/habits/habit-form';
import { useToday } from '@/features/habits/use-today';
import { deviceTimezone } from '@/features/profile/api';
import { messageOf } from '@/lib/errors';
import { space } from '@/theme/tokens';

export default function EditHabitScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const userId = useUserId();
  const today = useToday(deviceTimezone());
  const habits = useMyHabits(userId, today);
  const save = useSaveHabit(id);
  const setArchived = useSetHabitArchived();
  const [confirming, setConfirming] = useState(false);

  const habit = habits.data?.find((item) => item.id === id);
  const challenge = useChallenge(habit?.challenge_id);
  // While its challenge runs, the habit keeps the challenge's definition.
  const held = !!challenge.data && challengeState(challenge.data, today) !== 'ended';

  if (habit?.challenge_id && challenge.isPending) {
    return <Screen title="Edit habit" back={`/habits/${id}`} />;
  }

  if (!habit) {
    return (
      <Screen title="Edit habit" back={`/habits/${id}`}>
        {habits.isPending ? null : (
          <Card>
            <AppText variant="body" soft center>
              {habits.isError
                ? messageOf(habits.error, 'Could not load this habit.')
                : 'This habit no longer exists.'}
            </AppText>
          </Card>
        )}
      </Screen>
    );
  }

  return (
    <Screen title="Edit habit" back={`/habits/${id}`}>
      {held ? (
        <Card flat>
          <AppText variant="body">
            This habit is part of a challenge. What it asks and how often are set by the challenge,
            the same for everyone. Your reminders and who else sees it are yours to choose.
          </AppText>
        </Card>
      ) : null}
      <HabitForm
        // Remount if another device changes the habit while this screen is open.
        key={habit.updated_at}
        initial={toHabitInput(habit)}
        parts={held ? ['reminders', 'sharing'] : undefined}
        lockedCircleIds={held && challenge.data ? [challenge.data.circle_id] : undefined}
        submitLabel={save.isPending ? 'Saving...' : 'Save changes'}
        busy={save.isPending}
        error={save.isError ? messageOf(save.error, 'Could not save your changes. Try again.') : null}
        onSubmit={(input) => save.mutate(input, { onSuccess: () => router.dismissTo(`/habits/${id}`) })}
      />

      <View style={{ gap: space.sm }}>
        <Button label="Archive habit" tone="plain" block onPress={() => setConfirming(true)} />
        <AppText variant="small" soft center>
          {held
            ? 'Archiving this habit takes you out of the challenge. Its history is kept and you can restore it as a habit of your own.'
            : 'Archiving hides the habit from Today and from your circles. Its history is kept and you can restore it any time.'}
        </AppText>
      </View>

      <Dialog
        visible={confirming}
        title="Archive this habit?"
        body={
          held
            ? `You leave the challenge, and "${habit.title}" stops showing up on Today. You can restore it from your habit list as a habit of your own.`
            : `"${habit.title}" will stop showing up on Today. You can restore it from your habit list.`
        }
        confirmLabel={setArchived.isPending ? 'Archiving...' : 'Archive'}
        tone="sun"
        busy={setArchived.isPending}
        error={setArchived.isError ? messageOf(setArchived.error, 'Could not archive the habit.') : null}
        onCancel={() => setConfirming(false)}
        onConfirm={() =>
          setArchived.mutate(
            { habitId: habit.id, archived: true },
            { onSuccess: () => router.dismissTo('/habits') },
          )
        }
      />
    </Screen>
  );
}
