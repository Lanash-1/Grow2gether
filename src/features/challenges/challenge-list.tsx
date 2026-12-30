import { Link, type Href } from 'expo-router';
import { ChevronRight, Flag, Plus } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Pill } from '@/components/ui/pill';
import type { CircleWithMembers } from '@/features/circles/api';
import { CircleBadge } from '@/features/circles/circle-badge';
import { MemberStack } from '@/features/circles/member-stack';
import type { HabitWithProgress } from '@/features/habits/api';
import { useToday } from '@/features/habits/use-today';
import { deviceTimezone } from '@/features/profile/api';
import type { LocalDate } from '@/lib/dates';
import { messageOf } from '@/lib/errors';
import { accents, palette, space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import { useChallenges, useJoinChallenge, type Challenge } from './api';
import { challengeState, describeTerms, describeTiming, lastDay, tally } from './board';
import { takingPart, type Taking } from './participants';

export type ChallengeListProps = {
  circle: CircleWithMembers;
  /** Habits shared with the person's circles; those not in a challenge here are ignored. */
  habits: readonly HabitWithProgress[];
  userId: string | undefined;
};

/** A circle's challenges: the ones running or about to, then the ones that are over. */
export function ChallengeList({ circle, habits, userId }: ChallengeListProps) {
  const theme = useTheme();
  const timezone = deviceTimezone();
  const today = useToday(timezone);
  const challenges = useChallenges(circle.id);
  const join = useJoinChallenge();

  if (challenges.isPending) return null;
  if (challenges.isError) {
    return (
      <Card>
        <View style={styles.problem}>
          <AppText variant="body" soft center>
            {messageOf(challenges.error, "Could not load the circle's challenges.")}
          </AppText>
          <Button label="Try again" tone="plain" center onPress={() => challenges.refetch()} />
        </View>
      </Card>
    );
  }

  const start = (
    <Link href={{ pathname: '/circles/[id]/challenges/new', params: { id: circle.id } }} asChild>
      <Button
        label="Start a challenge"
        tone="grape"
        center
        icon={<Plus size={20} color={theme.onAccent} strokeWidth={2.5} />}
      />
    </Link>
  );

  if (challenges.data.length === 0) {
    return (
      <EmptyState
        tone="grape"
        icon={<Flag size={30} color={theme.onAccent} strokeWidth={2.5} />}
        title="No challenges yet"
        body="Pick a habit to take on together, such as 10k steps a day for a month. Everyone who joins is tracked side by side."
        action={start}
      />
    );
  }

  const card = (challenge: Challenge) => (
    <ChallengeCard
      key={challenge.id}
      challenge={challenge}
      people={takingPart(
        habits.filter((habit) => habit.challenge_id === challenge.id),
        circle.members,
        userId,
      )}
      userId={userId}
      today={today}
      timezone={timezone}
      joining={join.isPending && join.variables === challenge.id}
      error={
        join.isError && join.variables === challenge.id
          ? messageOf(join.error, 'Could not join the challenge. Try again.')
          : null
      }
      onJoin={() => join.mutate(challenge.id)}
    />
  );
  const open = challenges.data.filter((item) => challengeState(item, today) !== 'ended');
  const over = challenges.data.filter((item) => challengeState(item, today) === 'ended');

  return (
    <View style={styles.list}>
      {open.length === 0 ? (
        <Card>
          <AppText variant="body" soft center>
            Nothing is running right now.
          </AppText>
        </Card>
      ) : (
        open.map(card)
      )}
      {start}
      {over.length > 0 ? (
        <AppText variant="label" soft accessibilityRole="header">
          ENDED
        </AppText>
      ) : null}
      {over.map(card)}
    </View>
  );
}

type ChallengeCardProps = {
  challenge: Challenge;
  people: Taking[];
  userId: string | undefined;
  today: LocalDate;
  timezone: string;
  joining: boolean;
  error: string | null;
  onJoin: () => void;
};

function ChallengeCard({
  challenge,
  people,
  userId,
  today,
  timezone,
  joining,
  error,
  onJoin,
}: ChallengeCardProps) {
  const theme = useTheme();
  const tone = (challenge.color in accents ? challenge.color : 'grape') as AccentName;
  const state = challengeState(challenge, today);
  const count = tally(challenge, people, lastDay(challenge, timezone));
  const joined = people.some((person) => person.member.user_id === userId);
  const terms = describeTerms(challenge);
  const timing = describeTiming(challenge, today, timezone);
  const href: Href = {
    pathname: '/circles/[id]/challenges/[challengeId]',
    params: { id: challenge.circle_id, challengeId: challenge.id },
  };

  let taking: string;
  if (people.length === 0) taking = 'No one is taking part';
  else if (state === 'running' && count.asked > 0) {
    const period = challenge.schedule_type === 'weekly' ? 'this week' : 'today';
    taking = `${count.done} of ${count.asked} done ${period}`;
  } else taking = `${people.length} taking part`;

  return (
    <Card>
      <View style={styles.card}>
        <Link href={href} asChild>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`${challenge.title}. ${terms}. ${timing}.`}>
            {({ pressed }) => (
              <View style={[styles.header, { opacity: pressed ? 0.7 : 1 }]}>
                <CircleBadge emoji={challenge.emoji} color={challenge.color} size={48} />
                <View style={styles.text}>
                  <AppText variant="bodyBold" numberOfLines={2}>
                    {challenge.title}
                  </AppText>
                  <AppText variant="small" soft>
                    {terms}
                  </AppText>
                  <AppText variant="small" soft>
                    {timing}
                  </AppText>
                </View>
                {state === 'upcoming' ? <Pill label="Soon" tone="sky" /> : null}
                {state === 'ended' ? <Pill label="Ended" /> : null}
                <ChevronRight size={20} color={theme.textSoft} strokeWidth={2.5} />
              </View>
            )}
          </Pressable>
        </Link>

        <View style={[styles.footer, { borderTopColor: theme.surfaceAlt }]}>
          {people.length > 0 ? (
            <View style={styles.stack}>
              <MemberStack members={people.map((person) => person.member)} max={5} size={34} />
            </View>
          ) : null}
          <AppText variant="small" soft style={styles.taking}>
            {taking}
          </AppText>
          {state === 'ended' ? null : joined ? (
            <Pill label="You are in" tone="leaf" />
          ) : (
            <Button
              label={joining ? 'Joining...' : 'Join'}
              tone={tone}
              disabled={joining}
              accessibilityLabel={`Join ${challenge.title}`}
              onPress={onJoin}
            />
          )}
        </View>
        {error ? (
          <AppText variant="small" color={palette.coralDeep} accessibilityRole="alert">
            {error}
          </AppText>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: space.lg,
  },
  problem: {
    gap: space.md,
  },
  card: {
    gap: space.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 44,
    paddingTop: space.md,
    borderTopWidth: 1.5,
  },
  stack: {
    // The characters overlap; this makes room for the last one's overhang.
    paddingRight: space.sm,
  },
  taking: {
    flex: 1,
  },
});
