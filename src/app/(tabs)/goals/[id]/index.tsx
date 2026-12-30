import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { Check, Pencil, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { IconButton } from '@/components/ui/icon-button';
import { Pill } from '@/components/ui/pill';
import { ProgressBar } from '@/components/ui/progress-bar';
import { Screen } from '@/components/ui/screen';
import { useUserId } from '@/features/auth/session';
import { useCircles } from '@/features/circles/api';
import { CircleBadge } from '@/features/circles/circle-badge';
import {
  useDeleteGoal,
  useDeleteGoalUpdate,
  useGoalUpdates,
  useMyGoals,
  useSetGoalAbandoned,
  useSetMilestoneDone,
  type GoalMilestone,
  type GoalUpdate,
} from '@/features/goals/api';
import { GoalUpdateSheet, type GoalUpdateTarget } from '@/features/goals/goal-update-sheet';
import {
  deadlineLabel,
  formatValue,
  goalFraction,
  goalProgressLabel,
} from '@/features/goals/progress';
import { removePhoto } from '@/features/habits/photos';
import { StoredPhoto } from '@/features/habits/stored-photo';
import { useToday } from '@/features/habits/use-today';
import { deviceTimezone } from '@/features/profile/api';
import { formatDate, localDateIn } from '@/lib/dates';
import { messageOf } from '@/lib/errors';
import { timeAgo } from '@/lib/time-ago';
import { useNow } from '@/lib/use-now';
import { accents, border, palette, space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** Something the person is being asked to confirm. */
type Asking =
  | { about: 'untick'; milestone: GoalMilestone }
  | { about: 'update'; update: GoalUpdate }
  | { about: 'drop' }
  | { about: 'delete' };

export default function GoalScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const userId = useUserId();
  const timezone = deviceTimezone();
  const today = useToday(timezone);
  const now = useNow();
  const goals = useMyGoals(userId);
  const updates = useGoalUpdates(id);
  const { data: circles } = useCircles();

  const setDone = useSetMilestoneDone();
  const deleteUpdate = useDeleteGoalUpdate();
  const setAbandoned = useSetGoalAbandoned();
  const deleteGoal = useDeleteGoal();

  const [recording, setRecording] = useState<GoalUpdateTarget | null>(null);
  const [asking, setAsking] = useState<Asking | null>(null);

  const goal = goals.data?.find((item) => item.id === id);

  if (!goal) {
    return (
      <Screen title={goals.isPending ? '' : 'Goal'} back="/goals">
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

  const tone = (goal.color in accents ? goal.color : 'sun') as AccentName;
  const fraction = goalFraction(goal, goal.milestones);
  const progress = goalProgressLabel(goal, goal.milestones);
  const dropped = goal.status === 'abandoned';
  const sharedWith = (circles ?? [])
    .filter((circle) => goal.shares.some((share) => share.circle_id === circle.id))
    .map((circle) => circle.name);

  let standing: string | null = null;
  if (goal.status === 'achieved' && goal.achieved_at) {
    standing = `Achieved on ${formatDate(localDateIn(timezone, new Date(goal.achieved_at)))}`;
  } else if (goal.status === 'active') {
    standing = deadlineLabel(goal.deadline, today);
  }

  // The question on screen, and what answering yes does.
  const question = (() => {
    const done = () => setAsking(null);
    switch (asking?.about) {
      case 'untick': {
        const { milestone } = asking;
        const photo = updates.data?.find((update) => update.milestone_id === milestone.id)?.photo_path;
        return {
          title: 'Mark as not done?',
          body: `"${milestone.title}" will be open again, and the update about it is removed.`,
          confirmLabel: 'Mark not done',
          tone: 'sun' as const,
          mutation: setDone,
          run: () =>
            setDone.mutate(
              { milestoneId: milestone.id, done: false },
              {
                onSuccess: () => {
                  if (photo) void removePhoto(photo);
                  done();
                },
              },
            ),
        };
      }
      case 'update': {
        const { update } = asking;
        return {
          title: 'Remove this update?',
          body: update.milestone_id
            ? 'The milestone will be open again.'
            : 'Your goal goes back to where it stood before.',
          confirmLabel: 'Remove',
          tone: 'coral' as const,
          mutation: deleteUpdate,
          run: () =>
            deleteUpdate.mutate(update.id, {
              onSuccess: () => {
                if (update.photo_path) void removePhoto(update.photo_path);
                done();
              },
            }),
        };
      }
      case 'drop':
        return {
          title: 'Drop this goal?',
          body: 'It moves to Dropped and takes no more updates. You can pick it up again any time.',
          confirmLabel: 'Drop goal',
          tone: 'sun' as const,
          mutation: setAbandoned,
          run: () => setAbandoned.mutate({ goalId: goal.id, abandoned: true }, { onSuccess: done }),
        };
      case 'delete': {
        const photos = (updates.data ?? []).flatMap((update) => update.photo_path ?? []);
        return {
          title: 'Delete this goal?',
          body: `"${goal.title}" and all its updates will be gone for good.`,
          confirmLabel: 'Delete',
          tone: 'coral' as const,
          mutation: deleteGoal,
          run: () =>
            deleteGoal.mutate(goal.id, {
              onSuccess: () => {
                for (const photo of photos) void removePhoto(photo);
                router.dismissTo('/goals');
              },
            }),
        };
      }
      default:
        return null;
    }
  })();

  function ask(next: Asking) {
    setDone.reset();
    deleteUpdate.reset();
    setAbandoned.reset();
    deleteGoal.reset();
    setAsking(next);
  }

  return (
    <Screen
      title={goal.title}
      back="/goals"
      leading={<CircleBadge emoji={goal.emoji} color={goal.color} size={60} />}
      action={
        <Link href={{ pathname: '/goals/[id]/edit', params: { id: goal.id } }} asChild>
          <IconButton
            label="Edit goal"
            icon={<Pencil size={20} color={theme.text} strokeWidth={2.5} />}
          />
        </Link>
      }>
      <Card>
        <View style={styles.section}>
          <View style={styles.standing}>
            <AppText variant="title">{Math.floor(fraction * 100)}%</AppText>
            {goal.status === 'achieved' ? <Pill label="Achieved" tone="leaf" /> : null}
            {dropped ? <Pill label="Dropped" /> : null}
          </View>
          <ProgressBar progress={fraction} tone={tone} label={progress} />
          <View style={styles.facts}>
            <AppText variant="bodyBold">{progress}</AppText>
            {standing ? (
              <AppText variant="body" soft>
                {standing}
              </AppText>
            ) : null}
            <AppText variant="small" soft>
              {sharedWith.length > 0 ? `Shared with ${sharedWith.join(', ')}` : 'Private: only you see this goal'}
            </AppText>
          </View>
        </View>
      </Card>

      {goal.kind === 'numeric' && !dropped ? (
        <Button label="Log progress" size="lg" block tone={tone} onPress={() => setRecording({ goal })} />
      ) : null}

      {goal.kind === 'milestones' ? (
        <Card>
          <View style={styles.section}>
            <AppText variant="heading" accessibilityRole="header">
              Milestones
            </AppText>
            {goal.milestones.map((milestone) => {
              const done = !!milestone.completed_at;
              return (
                <Pressable
                  key={milestone.id}
                  accessibilityRole="checkbox"
                  accessibilityLabel={milestone.title}
                  accessibilityState={{ checked: done, disabled: dropped }}
                  disabled={dropped}
                  onPress={() =>
                    done ? ask({ about: 'untick', milestone }) : setRecording({ goal, milestone })
                  }>
                  {({ pressed }) => (
                    <View style={[styles.milestone, { opacity: pressed ? 0.7 : 1 }]}>
                      <View
                        style={[
                          styles.checkbox,
                          {
                            borderColor: theme.outline,
                            backgroundColor: done ? accents[tone].face : theme.surfaceAlt,
                          },
                        ]}>
                        {done ? <Check size={18} color={theme.onAccent} strokeWidth={3.5} /> : null}
                      </View>
                      <AppText variant="bodyBold" soft={done} style={styles.milestoneTitle}>
                        {milestone.title}
                      </AppText>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        </Card>
      ) : null}

      <Card>
        <View style={styles.section}>
          <AppText variant="heading" accessibilityRole="header">
            Updates
          </AppText>
          {updates.isError ? (
            <AppText variant="body" soft>
              {messageOf(updates.error, 'Could not load the updates.')}
            </AppText>
          ) : updates.data?.length === 0 ? (
            <AppText variant="body" soft>
              {goal.kind === 'numeric'
                ? 'Nothing yet. Log where you are to start the trail.'
                : 'Nothing yet. Tick off a milestone to start the trail.'}
            </AppText>
          ) : (
            (updates.data ?? []).map((update) => (
              <View
                key={update.id}
                style={[styles.update, { borderTopColor: theme.outline }]}>
                <View style={styles.updateHeader}>
                  <View style={styles.updateText}>
                    <AppText variant="bodyBold">
                      {update.milestone
                        ? `✓ ${update.milestone.title}`
                        : formatValue(update.value ?? 0, goal.unit)}
                    </AppText>
                    <AppText variant="small" soft>
                      {timeAgo(update.created_at, now, timezone)}
                    </AppText>
                  </View>
                  <IconButton
                    label="Remove this update"
                    icon={<Trash2 size={18} color={theme.textSoft} strokeWidth={2.5} />}
                    onPress={() => ask({ about: 'update', update })}
                  />
                </View>
                {update.note ? <AppText variant="body">{update.note}</AppText> : null}
                {update.photo_path ? (
                  <StoredPhoto path={update.photo_path} label="Photo attached to this update" />
                ) : null}
              </View>
            ))
          )}
        </View>
      </Card>

      <View style={styles.section}>
        {setAbandoned.isError && !asking ? (
          <AppText variant="small" center color={palette.coralDeep} accessibilityRole="alert">
            {messageOf(setAbandoned.error, 'Could not change the goal. Try again.')}
          </AppText>
        ) : null}
        {dropped ? (
          <Button
            label={setAbandoned.isPending ? 'Picking up...' : 'Pick this goal up again'}
            block
            disabled={setAbandoned.isPending}
            onPress={() => setAbandoned.mutate({ goalId: goal.id, abandoned: false })}
          />
        ) : goal.status === 'active' ? (
          <Button label="Drop this goal" tone="plain" block onPress={() => ask({ about: 'drop' })} />
        ) : null}
        <Button label="Delete goal" tone="plain" block onPress={() => ask({ about: 'delete' })} />
      </View>

      <GoalUpdateSheet target={recording} onClose={() => setRecording(null)} />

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

const styles = StyleSheet.create({
  section: {
    gap: space.md,
  },
  standing: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
  },
  facts: {
    gap: 2,
  },
  milestone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 44,
  },
  milestoneTitle: {
    flex: 1,
  },
  checkbox: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: border.width,
  },
  update: {
    gap: space.sm,
    paddingTop: space.md,
    borderTopWidth: 1.5,
  },
  updateHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
  },
  updateText: {
    flex: 1,
    gap: 2,
  },
});
