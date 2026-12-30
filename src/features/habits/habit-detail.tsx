import { Image } from 'expo-image';
import { Link, type Href } from 'expo-router';
import { ChevronRight, Flag, Pencil } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Character } from '@/characters/character';
import type { CharacterKind } from '@/characters/types';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { IconButton } from '@/components/ui/icon-button';
import { Pill } from '@/components/ui/pill';
import { Screen } from '@/components/ui/screen';
import { useUserId } from '@/features/auth/session';
import { useChallenge } from '@/features/challenges/api';
import { deviceTimezone } from '@/features/profile/api';
import { addDays, formatDay, localDateIn, weekStart } from '@/lib/dates';
import { messageOf } from '@/lib/errors';
import { accents, border, radius, space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import { useHabitDetail, type Checkin, type HabitDetail } from './api';
import { HabitCalendar } from './habit-calendar';
import { usePhotoUrl } from './photos';
import { describeSchedule, formatAmount } from './schedule';
import { calendarWeeks, completionRate, liveStreak, streakUnit } from './streaks';
import { useToday } from './use-today';

/** Weeks of history on the calendar. */
const WEEKS = 16;
/** Notes and photos listed under the calendar. */
const MAX_ENTRIES = 20;

export type HabitDetailViewProps = {
  habitId: string | undefined;
  /** The page this one hangs under: the habit list, or a circle. */
  back: Href;
};

/**
 * A habit's page: streaks, completion rate, a calendar of recent weeks, and
 * the notes and photos left on check-ins. The owner can edit from here;
 * circle mates the habit is shared with see the same page, read-only.
 */
export function HabitDetailView({ habitId, back }: HabitDetailViewProps) {
  const theme = useTheme();
  const userId = useUserId();
  // One week more than is drawn, in case the owner's date is ahead of this device's.
  const since = addDays(weekStart(useToday(deviceTimezone())), -7 * WEEKS);
  const { data: habit, isPending, isError, error } = useHabitDetail(habitId, since);

  if (!habit) {
    return (
      <Screen title={isPending ? '' : 'Habit'} back={back}>
        {isPending ? null : (
          <Card>
            <AppText variant="body" soft center>
              {isError
                ? messageOf(error, 'Could not load this habit.')
                : 'This habit is not available. It may have been removed or is no longer shared with you.'}
            </AppText>
          </Card>
        )}
      </Screen>
    );
  }

  const mine = habit.owner.id === userId;
  const accentName = (habit.color in accents ? habit.color : 'leaf') as AccentName;
  // The owner's day decides what counts as today.
  const today = localDateIn(habit.owner.timezone);
  const streak = liveStreak(habit, habit.stats, today);
  const best = habit.stats?.best_streak ?? 0;
  const rate = completionRate(habit, habit.checkins, today);
  const weeks = calendarWeeks(habit, habit.checkins, today, WEEKS);
  const entries = habit.checkins.filter((c) => c.note || c.photo_path).slice(0, MAX_ENTRIES);

  let subtitle = describeSchedule(habit);
  if (habit.kind === 'count') {
    subtitle += ` · ${formatAmount(habit.target ?? 0)}${habit.unit ? ` ${habit.unit}` : ''} a day`;
  }

  return (
    <Screen
      title={habit.title}
      subtitle={subtitle}
      back={back}
      leading={
        <View style={[styles.badge, { backgroundColor: accents[accentName].face, borderColor: theme.outline }]}>
          <Text style={styles.emoji} allowFontScaling={false}>
            {habit.emoji}
          </Text>
        </View>
      }
      action={
        mine ? (
          <Link href={`/habits/${habit.id}/edit`} asChild>
            <IconButton
              label="Edit habit"
              icon={<Pencil size={20} color={theme.text} strokeWidth={2.5} />}
            />
          </Link>
        ) : undefined
      }>
      {!mine || habit.archived_at ? (
        <View style={styles.owner}>
          {!mine ? (
            <>
              <Character
                kind={habit.owner.character_kind as CharacterKind}
                color={habit.owner.character_color as AccentName}
                size={40}
                animated={false}
                label={habit.owner.character_name}
              />
              <AppText variant="bodyBold" numberOfLines={1} style={styles.shrink}>
                {habit.owner.display_name}
              </AppText>
            </>
          ) : null}
          {habit.archived_at ? <Pill label="Archived" tone="sun" /> : null}
        </View>
      ) : null}

      {habit.challenge_id ? <ChallengeLink challengeId={habit.challenge_id} /> : null}

      <View style={styles.tiles}>
        <Tile
          label="Streak"
          value={streak > 0 ? String(streak) : '–'}
          caption={streak > 0 ? streakUnit(habit, streak) : 'not running'}
          tone={streak >= 2 ? 'sun' : undefined}
        />
        <Tile label="Best" value={String(best)} caption={streakUnit(habit, best)} />
        <Tile
          label="Last 30 days"
          value={rate === null ? '–' : `${Math.round(rate * 100)}%`}
          caption={rate === null ? 'too early to say' : 'completed'}
        />
        <Tile
          label="Check-ins"
          value={String(habit.stats?.total_completions ?? 0)}
          caption="in total"
        />
      </View>

      <Card>
        <HabitCalendar weeks={weeks} tone={accentName} />
      </Card>

      <View style={styles.section}>
        <AppText variant="heading" accessibilityRole="header">
          Notes and photos
        </AppText>
        {entries.length === 0 ? (
          <AppText variant="body" soft>
            {mine
              ? 'Add a note or a photo when you check in and it will show up here.'
              : 'Nothing yet. Notes and photos added at check-in show up here.'}
          </AppText>
        ) : (
          entries.map((entry) => <Entry key={entry.id} entry={entry} habit={habit} today={today} />)
        )}
      </View>
    </Screen>
  );
}

function Tile({
  label,
  value,
  caption,
  tone,
}: {
  label: string;
  value: string;
  caption: string;
  tone?: AccentName;
}) {
  const theme = useTheme();
  const color = tone ? theme.onAccent : undefined;
  return (
    <View style={styles.tile} accessible accessibilityLabel={`${label}: ${value} ${caption}`}>
      <Card tone={tone} flat>
        <AppText variant="small" soft={!tone} color={color} numberOfLines={1}>
          {label}
        </AppText>
        <AppText variant="title" color={color} numberOfLines={1}>
          {value}
        </AppText>
        <AppText variant="small" soft={!tone} color={color} numberOfLines={1}>
          {caption}
        </AppText>
      </Card>
    </View>
  );
}

function Entry({ entry, habit, today }: { entry: Checkin; habit: HabitDetail; today: string }) {
  const theme = useTheme();
  const photo = usePhotoUrl(entry.photo_path);
  const when =
    entry.local_date === today
      ? 'Today'
      : entry.local_date === addDays(today, -1)
        ? 'Yesterday'
        : formatDay(entry.local_date);

  let facts = when;
  if (habit.kind === 'count') {
    facts += ` · ${formatAmount(entry.value)}${habit.unit ? ` ${habit.unit}` : ''}`;
  }
  if (entry.backfilled) facts += ' · added late';

  return (
    <Card flat>
      <View style={styles.entry}>
        <AppText variant="label" soft>
          {facts}
        </AppText>
        {entry.note ? <AppText variant="body">{entry.note}</AppText> : null}
        {entry.photo_path ? (
          <View style={[styles.photoFrame, { borderColor: theme.outline, backgroundColor: theme.surfaceAlt }]}>
            {photo.data ? (
              <Image
                source={{ uri: photo.data }}
                style={styles.photo}
                contentFit="cover"
                accessibilityLabel={`Photo from ${when}`}
              />
            ) : (
              <AppText variant="small" soft center>
                {photo.isError ? 'Could not load the photo.' : 'Loading photo...'}
              </AppText>
            )}
          </View>
        ) : null}
      </View>
    </Card>
  );
}

/** Leads to the challenge a habit belongs to, for those who can see that challenge. */
function ChallengeLink({ challengeId }: { challengeId: string }) {
  const theme = useTheme();
  const { data: challenge } = useChallenge(challengeId);
  if (!challenge) return null;

  return (
    <Link
      href={{
        pathname: '/circles/[id]/challenges/[challengeId]',
        params: { id: challenge.circle_id, challengeId },
      }}
      asChild>
      <Pressable accessibilityRole="link" accessibilityLabel="Part of a challenge. Open it.">
        {({ pressed }) => (
          <View
            style={[
              styles.challenge,
              {
                opacity: pressed ? 0.7 : 1,
                borderColor: theme.outline,
                backgroundColor: theme.surfaceAlt,
              },
            ]}>
            <Flag size={18} color={theme.text} strokeWidth={2.5} />
            <AppText variant="bodyBold" style={styles.grow}>
              Part of a challenge
            </AppText>
            <ChevronRight size={20} color={theme.text} strokeWidth={2.5} />
          </View>
        )}
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  challenge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    borderWidth: border.width,
    borderRadius: radius.md,
  },
  grow: {
    flex: 1,
  },
  badge: {
    width: 60,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    borderWidth: border.width,
  },
  emoji: {
    fontSize: 30,
    lineHeight: 38,
  },
  owner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  shrink: {
    flexShrink: 1,
  },
  tiles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.md,
  },
  tile: {
    flexGrow: 1,
    flexBasis: 140,
  },
  section: {
    gap: space.md,
  },
  entry: {
    gap: space.sm,
  },
  photoFrame: {
    aspectRatio: 4 / 3,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: radius.lg,
    borderWidth: border.width,
  },
  photo: {
    width: '100%',
    height: '100%',
  },
});
