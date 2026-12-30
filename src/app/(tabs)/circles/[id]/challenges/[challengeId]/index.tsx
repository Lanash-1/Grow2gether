import { Link, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Flame, Pencil } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Character } from '@/characters/character';
import type { CharacterKind } from '@/characters/types';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { IconButton } from '@/components/ui/icon-button';
import { Pill } from '@/components/ui/pill';
import { ProgressBar } from '@/components/ui/progress-bar';
import { Screen } from '@/components/ui/screen';
import { useUserId } from '@/features/auth/session';
import {
  useChallenge,
  useChallengeHabits,
  useDeleteChallenge,
  useEndChallenge,
  useJoinChallenge,
  useLeaveChallenge,
} from '@/features/challenges/api';
import {
  challengeState,
  describeTerms,
  describeTiming,
  groupStreak,
  lastDay,
  recentDays,
  standingOf,
  tally,
  type ChallengeTerms,
} from '@/features/challenges/board';
import { DayDots } from '@/features/challenges/day-dots';
import { takingPart, type Taking } from '@/features/challenges/participants';
import { useCircle } from '@/features/circles/api';
import { CircleBadge } from '@/features/circles/circle-badge';
import { CircleUnavailable } from '@/features/circles/circle-unavailable';
import { useToday } from '@/features/habits/use-today';
import { deviceTimezone } from '@/features/profile/api';
import type { LocalDate } from '@/lib/dates';
import { messageOf } from '@/lib/errors';
import { accents, palette, space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** Something the person is being asked to confirm. */
type Asking = 'leave' | 'end' | 'delete';

export default function ChallengeScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { id, challengeId } = useLocalSearchParams<{ id: string; challengeId: string }>();
  const userId = useUserId();
  const timezone = deviceTimezone();
  const today = useToday(timezone);
  const { circle, isPending: circlePending } = useCircle(id);
  const { data: challenge, isPending, isError, error } = useChallenge(challengeId);
  const habits = useChallengeHabits(challengeId, challenge?.start_date);

  const join = useJoinChallenge();
  const leave = useLeaveChallenge();
  const end = useEndChallenge();
  const remove = useDeleteChallenge();
  const [asking, setAsking] = useState<Asking | null>(null);

  const back: Href = { pathname: '/circles/[id]', params: { id, view: 'challenges' } };
  if (circlePending || isPending) return <Screen title="" back={back} />;
  if (!circle) return <CircleUnavailable />;
  if (!challenge || challenge.circle_id !== circle.id) {
    return (
      <Screen title="Challenge" back={back}>
        <Card>
          <AppText variant="body" soft center>
            {isError
              ? messageOf(error, 'Could not load this challenge.')
              : 'This challenge is not available. It may have been deleted.'}
          </AppText>
        </Card>
      </Screen>
    );
  }

  const tone = (challenge.color in accents ? challenge.color : 'grape') as AccentName;
  const state = challengeState(challenge, today);
  const last = lastDay(challenge, timezone);
  const weekly = challenge.schedule_type === 'weekly';
  const people = takingPart(habits.data ?? [], circle.members, userId);
  const mine = people.find((person) => person.member.user_id === userId);
  const canManage = challenge.created_by === userId || circle.owner_id === userId;
  const starter = circle.members.find((member) => member.user_id === challenge.created_by);
  const count = tally(challenge, people, last);
  const streak = groupStreak(challenge, people, last);
  const unit = weekly ? 'week' : 'day';

  // The question on screen, and what answering yes does.
  const question = (() => {
    const done = () => setAsking(null);
    switch (asking) {
      case 'leave':
        return {
          title: 'Leave this challenge?',
          body: `Your "${challenge.title}" habit is archived with its history. You can restore it from your habit list as a habit of your own.`,
          confirmLabel: 'Leave',
          tone: 'sun' as const,
          mutation: leave,
          run: () => leave.mutate(challenge.id, { onSuccess: done }),
        };
      case 'end':
        return {
          title: 'End this challenge now?',
          body: 'The results so far are kept. Everyone keeps their habit and is free to change it.',
          confirmLabel: 'End challenge',
          tone: 'sun' as const,
          mutation: end,
          run: () => end.mutate(challenge.id, { onSuccess: done }),
        };
      case 'delete':
        return {
          title: 'Delete this challenge?',
          body: `"${challenge.title}" and its results will be gone for good. Everyone keeps their habit.`,
          confirmLabel: 'Delete',
          tone: 'coral' as const,
          mutation: remove,
          run: () => remove.mutate(challenge.id, { onSuccess: () => router.dismissTo(back) }),
        };
      default:
        return null;
    }
  })();

  function ask(next: Asking) {
    leave.reset();
    end.reset();
    remove.reset();
    setAsking(next);
  }

  return (
    <Screen
      title={challenge.title}
      subtitle={describeTerms(challenge)}
      back={back}
      leading={<CircleBadge emoji={challenge.emoji} color={challenge.color} size={60} />}
      action={
        canManage && state !== 'ended' ? (
          <Link
            href={{
              pathname: '/circles/[id]/challenges/[challengeId]/edit',
              params: { id, challengeId },
            }}
            asChild>
            <IconButton
              label="Edit challenge"
              icon={<Pencil size={20} color={theme.text} strokeWidth={2.5} />}
            />
          </Link>
        ) : undefined
      }>
      <Card>
        <View style={styles.section}>
          <View style={styles.standing}>
            <AppText variant="heading" style={styles.grow}>
              {describeTiming(challenge, today, timezone)}
            </AppText>
            {state === 'upcoming' ? <Pill label="Soon" tone="sky" /> : null}
            {state === 'ended' ? <Pill label="Ended" /> : null}
          </View>
          {state === 'running' && count.asked > 0 ? (
            <View style={styles.tally}>
              <AppText variant="bodyBold">
                {count.done} of {count.asked} done {weekly ? 'this week' : 'today'}
              </AppText>
              <ProgressBar
                progress={count.done / count.asked}
                tone={tone}
                label={`${count.done} of ${count.asked} done`}
              />
            </View>
          ) : null}
          {/* Once it is over, a streak that ended at nothing says nothing. */}
          {people.length > 1 && (state === 'running' || (state === 'ended' && streak > 0)) ? (
            <View style={styles.streak}>
              <Flame
                size={20}
                color={theme.text}
                fill={streak > 0 ? palette.coral : 'transparent'}
                strokeWidth={2.5}
              />
              <AppText variant="body" style={styles.grow}>
                {streak > 0
                  ? `${state === 'ended' ? 'Closed with ' : ''}${streak} ${unit}${streak === 1 ? '' : 's'} in a row that everyone finished`
                  : `No group streak yet. It grows each ${unit} everyone finishes.`}
              </AppText>
            </View>
          ) : null}
          <AppText variant="small" soft>
            {starter
              ? `Started by ${starter.user_id === userId ? 'you' : starter.profile.display_name} in ${circle.name}`
              : `A challenge in ${circle.name}`}
            {challenge.end_date && state !== 'ended' ? ` · runs to ${shortDate(challenge.end_date)}` : ''}
          </AppText>
        </View>
      </Card>

      {state === 'ended' ? null : mine ? (
        <Card flat>
          <View style={styles.section}>
            <AppText variant="body">
              {state === 'upcoming'
                ? 'You are in. Once it starts, the challenge is on your Today list as a habit, where you check in. You can set your reminders now.'
                : 'You are in. The challenge is on your Today list as a habit, where you check in and set your reminders.'}
            </AppText>
            <Link href={{ pathname: '/habits/[id]', params: { id: mine.habitId } }} asChild>
              <Button label="Open my habit" tone="plain" />
            </Link>
          </View>
        </Card>
      ) : (
        <View style={styles.section}>
          <Button
            label={join.isPending ? 'Joining...' : 'Join the challenge'}
            size="lg"
            block
            tone={tone}
            disabled={join.isPending}
            onPress={() => join.mutate(challenge.id)}
          />
          {join.isError ? (
            <AppText variant="small" center color={palette.coralDeep} accessibilityRole="alert">
              {messageOf(join.error, 'Could not join the challenge. Try again.')}
            </AppText>
          ) : null}
        </View>
      )}

      <Card>
        <View style={styles.section}>
          <AppText variant="heading" accessibilityRole="header">
            Taking part
          </AppText>
          {habits.isError ? (
            <AppText variant="body" soft>
              {messageOf(habits.error, 'Could not load who is taking part.')}
            </AppText>
          ) : habits.isPending ? null : people.length === 0 ? (
            <AppText variant="body" soft>
              No one yet.
            </AppText>
          ) : (
            people.map((person) => (
              <PersonRow
                key={person.member.user_id}
                person={person}
                challenge={challenge}
                last={last}
                tone={tone}
                isMe={person.member.user_id === userId}
                over={state === 'ended'}
              />
            ))
          )}
        </View>
      </Card>

      {(mine && state !== 'ended') || canManage ? (
        <View style={styles.section}>
          {mine && state !== 'ended' ? (
            <Button label="Leave challenge" tone="plain" block onPress={() => ask('leave')} />
          ) : null}
          {/* One that has not started has nothing to keep: it is deleted instead. */}
          {canManage && state === 'running' ? (
            <Button label="End challenge now" tone="plain" block onPress={() => ask('end')} />
          ) : null}
          {canManage ? (
            <Button label="Delete challenge" tone="plain" block onPress={() => ask('delete')} />
          ) : null}
        </View>
      ) : null}

      <Dialog
        visible={question !== null}
        title={question?.title ?? ''}
        body={question?.body ?? ''}
        confirmLabel={question?.mutation.isPending ? 'Working...' : (question?.confirmLabel ?? '')}
        tone={question?.tone}
        busy={question?.mutation.isPending}
        error={
          question?.mutation.isError
            ? messageOf(question.mutation.error, 'That did not go through. Try again.')
            : null
        }
        onCancel={() => setAsking(null)}
        onConfirm={() => question?.run()}
      />
    </Screen>
  );
}

/** A date without its year, such as `31 Jan`. */
function shortDate(date: LocalDate): string {
  const [, month, day] = date.split('-').map(Number);
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${day} ${names[month - 1]}`;
}

type PersonRowProps = {
  person: Taking;
  challenge: ChallengeTerms;
  last: LocalDate | null;
  tone: AccentName;
  isMe: boolean;
  /** The challenge has ended: nothing is open any more. */
  over: boolean;
};

function PersonRow({ person, challenge, last, tone, isMe, over }: PersonRowProps) {
  const { profile } = person.member;
  const standing = standingOf(challenge, person, last);
  const weekly = challenge.schedule_type === 'weekly';
  const unit = weekly ? 'week' : 'day';

  let summary: string;
  if (standing.rate === null && standing.doneNow === null) {
    summary = over ? 'Joined, nothing counted' : 'Ready to start';
  } else {
    summary = `${standing.done} ${unit}${standing.done === 1 ? '' : 's'} done`;
    if (!over && standing.doneNow === true) {
      summary += weekly ? ' · this week met' : ' · done today';
    }
    if (!over && standing.doneNow === false) {
      summary += weekly ? ' · this week open' : ' · not yet today';
    }
  }

  return (
    <View style={styles.person}>
      <Character
        kind={profile.character_kind as CharacterKind}
        color={profile.character_color as AccentName}
        mood={standing.doneNow && !over ? 'celebrating' : 'idle'}
        size={52}
        animated={false}
        label={profile.character_name}
      />
      <View style={styles.personText}>
        <View style={styles.name}>
          <AppText variant="bodyBold" numberOfLines={1} style={styles.shrink}>
            {profile.display_name}
          </AppText>
          {isMe ? <Pill label="You" /> : null}
        </View>
        <AppText variant="small" soft>
          {summary}
        </AppText>
        <DayDots days={recentDays(challenge, person, last)} tone={tone} />
      </View>
      {standing.rate === null ? null : (
        <AppText
          variant="heading"
          accessibilityLabel={`${Math.round(standing.rate * 100)} percent of what was asked`}>
          {Math.round(standing.rate * 100)}%
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: space.md,
  },
  standing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  grow: {
    flex: 1,
  },
  tally: {
    gap: space.sm,
  },
  streak: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  personText: {
    flex: 1,
    gap: space.xs,
  },
  name: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  shrink: {
    flexShrink: 1,
  },
});
