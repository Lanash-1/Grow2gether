import { Link } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { Pill } from '@/components/ui/pill';
import { ProgressBar } from '@/components/ui/progress-bar';
import { CircleBadge } from '@/features/circles/circle-badge';
import type { LocalDate } from '@/lib/dates';
import { accents, space, type AccentName } from '@/theme/tokens';

import type { GoalWithParts } from './api';
import { deadlineLabel, goalFraction, goalProgressLabel } from './progress';

export type GoalCardProps = {
  goal: GoalWithParts;
  today: LocalDate;
};

/** One goal in the list: what it is, how far along, and when it is due. */
export function GoalCard({ goal, today }: GoalCardProps) {
  const tone = (goal.color in accents ? goal.color : 'sun') as AccentName;
  const progress = goalProgressLabel(goal, goal.milestones);
  const due = goal.status === 'active' ? deadlineLabel(goal.deadline, today) : null;
  const detail = [progress, due].filter(Boolean).join(' · ');

  return (
    <Link href={{ pathname: '/goals/[id]', params: { id: goal.id } }} asChild>
      <Pressable accessibilityRole="link" accessibilityLabel={`${goal.title}. ${detail}`}>
        {({ pressed }) => (
          <View style={{ opacity: pressed ? 0.7 : 1 }}>
            <Card>
              <View style={styles.content}>
                <View style={styles.header}>
                  <CircleBadge emoji={goal.emoji} color={goal.color} size={48} />
                  <View style={styles.text}>
                    <AppText variant="bodyBold" numberOfLines={2}>
                      {goal.title}
                    </AppText>
                    <AppText variant="small" soft>
                      {detail}
                    </AppText>
                  </View>
                  {goal.status === 'achieved' ? <Pill label="Achieved" tone="leaf" /> : null}
                  {goal.status === 'abandoned' ? <Pill label="Dropped" /> : null}
                </View>
                <ProgressBar
                  progress={goalFraction(goal, goal.milestones)}
                  tone={tone}
                  label={progress}
                />
              </View>
            </Card>
          </View>
        )}
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  content: {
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
});
