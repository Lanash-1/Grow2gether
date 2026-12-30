import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';

import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { DateField } from '@/components/ui/date-field';
import { Screen } from '@/components/ui/screen';
import { useChallenge, useUpdateChallenge, type Challenge } from '@/features/challenges/api';
import { HabitForm, NEW_HABIT } from '@/features/habits/habit-form';
import { useToday } from '@/features/habits/use-today';
import { deviceTimezone } from '@/features/profile/api';
import { messageOf } from '@/lib/errors';
import type { AccentName } from '@/theme/tokens';

export default function EditChallengeScreen() {
  const { id, challengeId } = useLocalSearchParams<{ id: string; challengeId: string }>();
  const challenge = useChallenge(challengeId);
  const parent: Href = {
    pathname: '/circles/[id]/challenges/[challengeId]',
    params: { id, challengeId },
  };

  return (
    <Screen title="Edit challenge" back={parent}>
      {challenge.data ? (
        // Remount if someone else changes the challenge while this screen is open.
        <EditForm key={challenge.data.updated_at} challenge={challenge.data} parent={parent} />
      ) : challenge.isPending ? null : (
        <Card>
          <AppText variant="body" soft center>
            {challenge.isError
              ? messageOf(challenge.error, 'Could not load this challenge.')
              : 'This challenge is not available. It may have been deleted.'}
          </AppText>
        </Card>
      )}
    </Screen>
  );
}

function EditForm({ challenge, parent }: { challenge: Challenge; parent: Href }) {
  const router = useRouter();
  const today = useToday(deviceTimezone());
  const update = useUpdateChallenge(challenge.id);
  const [endDate, setEndDate] = useState(challenge.end_date);

  return (
    <HabitForm
      what="challenge"
      parts={['identity']}
      initial={{
        ...NEW_HABIT,
        title: challenge.title,
        emoji: challenge.emoji,
        color: challenge.color as AccentName,
      }}
      submitLabel={update.isPending ? 'Saving...' : 'Save changes'}
      busy={update.isPending}
      error={
        update.isError ? messageOf(update.error, 'Could not save your changes. Try again.') : null
      }
      onSubmit={({ title, emoji, color }) =>
        update.mutate(
          { title, emoji, color, endDate },
          { onSuccess: () => router.dismissTo(parent) },
        )
      }>
      <DateField
        label="Last day (optional)"
        value={endDate}
        onChange={setEndDate}
        placeholder="Runs until it is ended"
        min={challenge.start_date > today ? challenge.start_date : today}
      />
      <AppText variant="small" soft>
        What is tracked and how often stay as they are once a challenge has started, so that
        everyone is measured alike.
      </AppText>
    </HabitForm>
  );
}
