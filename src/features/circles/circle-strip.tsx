import { Link } from 'expo-router';
import { Check, ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { Character } from '@/characters/character';
import type { CharacterKind } from '@/characters/types';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import type { HabitWithProgress } from '@/features/habits/api';
import { palette, space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import type { CircleWithMembers } from './api';
import { describeDay, memberDays } from './board';
import { CircleBadge } from './circle-badge';

export type CircleStripProps = {
  circle: CircleWithMembers;
  habits: readonly HabitWithProgress[];
  userId: string | undefined;
};

/** A circle at a glance: each member's character and how far through today they are. */
export function CircleStrip({ circle, habits, userId }: CircleStripProps) {
  const theme = useTheme();
  const days = memberDays(circle, habits, userId);
  const summary = days
    .map((entry) => `${entry.member.profile.display_name}: ${describeDay(entry).toLowerCase()}`)
    .join('. ');

  return (
    <Link href={`/circles/${circle.id}`} asChild>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${circle.name}. ${summary}`}
        style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
        <Card>
          <View style={styles.root}>
            <View style={styles.header}>
              <CircleBadge emoji={circle.emoji} color={circle.color} size={36} />
              <AppText variant="bodyBold" numberOfLines={1} style={styles.name}>
                {circle.name}
              </AppText>
              <ChevronRight size={22} color={theme.textSoft} strokeWidth={2.5} />
            </View>
            <View style={styles.members}>
              {days.map(({ member, day }) => (
                <View key={member.user_id} style={styles.member}>
                  <Character
                    kind={member.profile.character_kind as CharacterKind}
                    color={member.profile.character_color as AccentName}
                    mood={day.mood}
                    size={44}
                    animated={false}
                  />
                  {day.allDone ? (
                    <View style={[styles.tick, { backgroundColor: palette.leaf, borderColor: theme.outline }]}>
                      <Check size={11} color={theme.onAccent} strokeWidth={4} />
                    </View>
                  ) : (
                    <AppText variant="label" soft style={styles.count}>
                      {day.expected > 0 ? `${day.done.length}/${day.expected}` : '–'}
                    </AppText>
                  )}
                </View>
              ))}
            </View>
          </View>
        </Card>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: space.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  name: {
    flex: 1,
  },
  members: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.md,
  },
  member: {
    alignItems: 'center',
    gap: 2,
    minWidth: 44,
  },
  count: {
    fontSize: 12,
    lineHeight: 18,
  },
  tick: {
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
    borderWidth: 1.5,
  },
});
