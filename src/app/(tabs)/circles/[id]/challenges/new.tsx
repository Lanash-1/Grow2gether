import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';

import { AppText } from '@/components/ui/app-text';
import { DateField } from '@/components/ui/date-field';
import { Screen } from '@/components/ui/screen';
import { useCreateChallenge } from '@/features/challenges/api';
import { useCircle } from '@/features/circles/api';
import { CircleUnavailable } from '@/features/circles/circle-unavailable';
import { HabitForm, NEW_HABIT } from '@/features/habits/habit-form';
import { useToday } from '@/features/habits/use-today';
import { deviceTimezone } from '@/features/profile/api';
import type { LocalDate } from '@/lib/dates';
import { messageOf } from '@/lib/errors';

export default function NewChallengeScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const today = useToday(deviceTimezone());
  const { circle, isPending } = useCircle(id);
  const create = useCreateChallenge(id);
  const [startDate, setStartDate] = useState<LocalDate | null>(null);
  const [endDate, setEndDate] = useState<LocalDate | null>(null);

  const back: Href = { pathname: '/circles/[id]', params: { id, view: 'challenges' } };
  if (isPending) return <Screen title="" back={back} />;
  if (!circle) return <CircleUnavailable />;

  const firstDay = startDate ?? today;

  return (
    <Screen
      title="New challenge"
      subtitle={`A habit ${circle.name} takes on together.`}
      back={back}>
      <HabitForm
        what="challenge"
        parts={['identity', 'terms']}
        initial={{ ...NEW_HABIT, emoji: '🏃', color: 'grape' }}
        submitLabel={create.isPending ? 'Starting...' : 'Start challenge'}
        busy={create.isPending}
        error={
          create.isError ? messageOf(create.error, 'Could not start the challenge. Try again.') : null
        }
        onSubmit={(input) =>
          create.mutate(
            { ...input, startDate, endDate },
            { onSuccess: () => router.dismissTo(back) },
          )
        }>
        <DateField
          label="First day"
          value={startDate}
          onChange={(date) => {
            setStartDate(date);
            // The last day cannot come before the first.
            if (date && endDate && endDate < date) setEndDate(null);
          }}
          placeholder="Today"
          min={today}
        />
        <DateField
          label="Last day (optional)"
          value={endDate}
          onChange={setEndDate}
          placeholder="Runs until it is ended"
          min={firstDay}
        />
        <AppText variant="small" soft>
          You take part from the start. Everyone who joins gets the challenge as a habit of their
          own, with the same target and schedule, and can set their own reminders.
        </AppText>
      </HabitForm>
    </Screen>
  );
}
