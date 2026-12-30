import { Link, useLocalSearchParams, type Href } from 'expo-router';
import { UserRound } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Character } from '@/characters/character';
import type { CharacterKind } from '@/characters/types';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Pill } from '@/components/ui/pill';
import { ProgressBar } from '@/components/ui/progress-bar';
import { Screen } from '@/components/ui/screen';
import { useUserId } from '@/features/auth/session';
import { useCircle } from '@/features/circles/api';
import { CircleBadge } from '@/features/circles/circle-badge';
import { CircleUnavailable } from '@/features/circles/circle-unavailable';
import { goalFraction, goalProgressLabel } from '@/features/goals/progress';
import { describeSchedule } from '@/features/habits/schedule';
import { StreakBadge } from '@/features/habits/streak-badge';
import { liveStreak, streakUnit } from '@/features/habits/streaks';
import { useToday } from '@/features/habits/use-today';
import { deviceTimezone } from '@/features/profile/api';
import {
  useFriendGoals,
  useFriendHabits,
  type FriendGoal,
  type FriendHabit,
} from '@/features/profile/friend';
import { LevelMeter } from '@/features/profile/level-meter';
import { messageOf } from '@/lib/errors';
import { accents, border, space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/**
 * A circle mate, as far as the signed-in person may see them: their buddy and
 * level, and the habits and goals they share with circles the two are both in.
 */
export default function PersonScreen() {
  const theme = useTheme();
  const { id, userId: personId } = useLocalSearchParams<{ id: string; userId: string }>();
  const me = useUserId();
  const { circle, data: circles, isPending } = useCircle(id);
  const member = circle?.members.find((m) => m.user_id === personId);

  const habits = useFriendHabits(member ? personId : undefined);
  const goals = useFriendGoals(member ? personId : undefined);
  // Their streaks are judged on their own calendar.
  const today = useToday(member?.profile.timezone ?? deviceTimezone());

  // The circle, on whichever of its views the person came from.
  const back: Href = { pathname: '/circles/[id]', params: { id } };

  if (isPending) return <Screen title="" back={back} />;
  if (!circle) return <CircleUnavailable />;
  if (!member) {
    return (
      <Screen title="Member" back={back}>
        <EmptyState
          tone="sky"
          icon={<UserRound size={30} color={theme.onAccent} strokeWidth={2.5} />}
          title="No longer in this circle"
          body="They have left, so what they shared here is gone with them."
        />
      </Screen>
    );
  }

  const { profile } = member;
  const isMe = personId === me;
  // Circles the two are both in. Every circle the person sees is one of theirs.
  const common = (circles ?? []).filter((c) => c.members.some((m) => m.user_id === personId));
  const circleNames = new Map(common.map((c) => [c.id, c.name]));
  const failed = habits.isLoadingError ? habits : goals.isLoadingError ? goals : null;
  const nothing = habits.data?.length === 0 && goals.data?.length === 0;

  return (
    <Screen title={profile.display_name} back={back}>
      <Card>
        <View style={styles.hero}>
          <Character
            kind={profile.character_kind as CharacterKind}
            color={profile.character_color as AccentName}
            size={130}
            label={profile.character_name}
          />
          <View style={styles.names}>
            <AppText variant="title" center>
              {profile.character_name}
            </AppText>
            <AppText variant="body" soft center>
              {isMe ? 'This is how your circles see you.' : `${profile.display_name}'s buddy`}
            </AppText>
          </View>
          <LevelMeter xp={profile.xp} />
        </View>
      </Card>

      {isMe ? null : (
        <Card>
          <View style={styles.section}>
            <AppText variant="heading">
              {common.length === 1 ? 'Your circle together' : 'Your circles together'}
            </AppText>
            <View style={styles.circles}>
              {common.map((c) => (
                <View key={c.id} style={styles.circle}>
                  <CircleBadge emoji={c.emoji} color={c.color} size={32} />
                  <AppText variant="bodyBold" numberOfLines={1} style={styles.shrink}>
                    {c.name}
                  </AppText>
                </View>
              ))}
            </View>
            <AppText variant="small" soft>
              You see what {profile.display_name} shares with {common.length === 1 ? 'it' : 'them'},
              and nothing else.
            </AppText>
          </View>
        </Card>
      )}

      {failed ? (
        <Card>
          <View style={styles.section}>
            <AppText variant="body" soft center>
              {messageOf(failed.error, 'Could not load what they share.')}
            </AppText>
            <Button label="Try again" tone="plain" center onPress={() => failed.refetch()} />
          </View>
        </Card>
      ) : nothing ? (
        <Card>
          <AppText variant="body" soft center>
            {isMe
              ? 'You are not sharing any habits or goals with your circles yet.'
              : `${profile.display_name} is not sharing any habits or goals with you yet.`}
          </AppText>
        </Card>
      ) : null}

      {habits.data && habits.data.length > 0 ? (
        <Card>
          <View style={styles.section}>
            <AppText variant="heading">Habits</AppText>
            {habits.data.map((habit) => (
              <HabitLine
                key={habit.id}
                habit={habit}
                streak={liveStreak(habit, habit.stats, today)}
                // Opened in a circle it is shared with: this one if it can be.
                circleId={habit.shares.some((s) => s.circle_id === id) ? id : habit.shares[0].circle_id}
                personId={personId}
                sharedIn={habit.shares.map((s) => circleNames.get(s.circle_id)).filter(Boolean).join(', ')}
              />
            ))}
          </View>
        </Card>
      ) : null}

      {goals.data && goals.data.length > 0 ? (
        <Card>
          <View style={styles.section}>
            <AppText variant="heading">Goals</AppText>
            {goals.data.map((goal) => (
              <GoalLine key={goal.id} goal={goal} />
            ))}
          </View>
        </Card>
      ) : null}
    </Screen>
  );
}

type HabitLineProps = {
  habit: FriendHabit;
  streak: number;
  circleId: string;
  personId: string;
  /** Names of the shared circles the habit is in. */
  sharedIn: string;
};

function HabitLine({ habit, streak, circleId, personId, sharedIn }: HabitLineProps) {
  const detail = [describeSchedule(habit), sharedIn].filter(Boolean).join(' · ');
  return (
    <Link
      href={{
        pathname: '/circles/[id]/habits/[habitId]',
        params: { id: circleId, habitId: habit.id, person: personId },
      }}
      asChild>
      {/* The layout sits on an inner view: a link replaces its child's own style. */}
      <Pressable accessibilityRole="link" accessibilityLabel={`${habit.title}. ${detail}`}>
        {({ pressed }) => (
          <View style={[styles.line, { opacity: pressed ? 0.6 : 1 }]}>
            <Text style={styles.emoji} allowFontScaling={false}>
              {habit.emoji}
            </Text>
            <View style={styles.lineText}>
              <AppText variant="bodyBold" numberOfLines={1}>
                {habit.title}
              </AppText>
              <AppText variant="small" soft numberOfLines={1}>
                {detail}
              </AppText>
            </View>
            <StreakBadge count={streak} unit={streakUnit(habit, streak)} />
          </View>
        )}
      </Pressable>
    </Link>
  );
}

function GoalLine({ goal }: { goal: FriendGoal }) {
  const theme = useTheme();
  const tone = (goal.color in accents ? goal.color : 'sun') as AccentName;
  const progress = goalProgressLabel(goal, goal.milestones);
  return (
    <View
      accessible
      accessibilityLabel={`${goal.title}. ${progress}`}
      style={[styles.goal, { borderColor: theme.outline, backgroundColor: theme.surfaceAlt }]}>
      <View style={styles.line}>
        <Text style={styles.emoji} allowFontScaling={false}>
          {goal.emoji}
        </Text>
        <View style={styles.lineText}>
          <AppText variant="bodyBold" numberOfLines={2}>
            {goal.title}
          </AppText>
          <AppText variant="small" soft>
            {progress}
          </AppText>
        </View>
        {goal.status === 'achieved' ? <Pill label="Achieved" tone="leaf" /> : null}
      </View>
      <ProgressBar progress={goalFraction(goal, goal.milestones)} tone={tone} label={progress} />
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    alignItems: 'center',
    gap: space.lg,
    paddingVertical: space.sm,
  },
  names: {
    gap: space.xs,
  },
  section: {
    gap: space.lg,
  },
  circles: {
    gap: space.md,
  },
  circle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  shrink: {
    flexShrink: 1,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  lineText: {
    flex: 1,
    gap: 2,
  },
  emoji: {
    fontSize: 26,
    lineHeight: 32,
  },
  goal: {
    gap: space.md,
    padding: space.md,
    borderRadius: 16,
    borderWidth: border.width,
  },
});
