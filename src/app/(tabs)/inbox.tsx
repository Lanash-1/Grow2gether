import { useFocusEffect, useRouter } from 'expo-router';
import { AlarmClock, Bell, Flame, ListChecks, Trophy, type LucideIcon } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Character } from '@/characters/character';
import type { CharacterKind } from '@/characters/types';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { useUserId } from '@/features/auth/session';
import { useCheckIn, useMyHabits, type HabitWithProgress } from '@/features/habits/api';
import { statusOn } from '@/features/habits/schedule';
import { useToday } from '@/features/habits/use-today';
import { useInbox, useMarkInboxRead, type InboxItem } from '@/features/notifications/api';
import { isAboutOwnHabits, linkFor } from '@/features/notifications/links';
import { usePushStatus, useTurnOnPush } from '@/features/notifications/push';
import { useReplyToNudge } from '@/features/nudges/api';
import { deviceTimezone, useMyProfile } from '@/features/profile/api';
import { localDateIn, type LocalDate } from '@/lib/dates';
import { messageOf } from '@/lib/errors';
import { timeAgo } from '@/lib/time-ago';
import { useNow } from '@/lib/use-now';
import { border, palette, space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** The picture for the app's own alerts, which come from no one. */
const ICONS: Record<string, LucideIcon> = {
  reminder: AlarmClock,
  end_of_day: ListChecks,
  streak_at_risk: Flame,
  weekly_recap: Trophy,
};

export default function InboxScreen() {
  const theme = useTheme();
  const userId = useUserId();
  const { data: profile } = useMyProfile(userId);
  const timezone = profile?.timezone ?? deviceTimezone();
  const today = useToday(timezone);
  const now = useNow();
  const inbox = useInbox();
  const { data: habits } = useMyHabits(userId, today);
  const { mutate: markRead } = useMarkInboxRead();
  const { data: push } = usePushStatus();
  const turnOnPush = useTurnOnPush();

  // What was unread when the person arrived stays highlighted while they
  // look, even though opening the inbox marks it read.
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const unread = (inbox.data ?? [])
    .filter((item) => !item.read_at)
    .map((item) => item.id)
    .join(',');

  useFocusEffect(
    useCallback(() => {
      if (!unread) return;
      setFresh((seen) => new Set([...seen, ...unread.split(',')]));
      const timer = setTimeout(() => markRead(), 1000);
      return () => clearTimeout(timer);
    }, [unread, markRead]),
  );
  useFocusEffect(useCallback(() => () => setFresh(new Set()), []));

  const items = inbox.data ?? [];

  return (
    <Screen title="Inbox" subtitle="Nudges, cheers and recaps from your circles.">
      {push === 'off' ? (
        <Card tone="sun">
          <View style={styles.problem}>
            <AppText variant="bodyBold" color={theme.onAccent}>
              Hear about nudges as they happen
            </AppText>
            <Button
              label={turnOnPush.isPending ? 'Asking...' : 'Turn on notifications'}
              tone="plain"
              disabled={turnOnPush.isPending}
              onPress={() => turnOnPush.mutate()}
            />
          </View>
        </Card>
      ) : null}
      {inbox.isError ? (
        <Card>
          <View style={styles.problem}>
            <AppText variant="body" soft center>
              {messageOf(inbox.error, 'Could not load your inbox.')}
            </AppText>
            <Button label="Try again" tone="plain" center onPress={() => inbox.refetch()} />
          </View>
        </Card>
      ) : inbox.isPending ? null : items.length === 0 ? (
        <EmptyState
          tone="coral"
          icon={<Bell size={30} color={theme.onAccent} strokeWidth={2.5} />}
          title="Nothing new"
          body="Reminders, nudges and reactions to your check-ins land here."
        />
      ) : (
        <View style={styles.list}>
          {items.map((item) => (
            <InboxRow
              key={item.id}
              item={item}
              fresh={fresh.has(item.id)}
              now={now}
              timezone={timezone}
              today={today}
              habit={habits?.find((habit) => habit.id === item.habit_id)}
            />
          ))}
        </View>
      )}
    </Screen>
  );
}

type InboxRowProps = {
  item: InboxItem;
  /** Unread when the person opened the inbox. */
  fresh: boolean;
  now: Date;
  timezone: string;
  today: LocalDate;
  /** The person's own habit the notification is about, if it is one of theirs. */
  habit: HabitWithProgress | undefined;
};

function InboxRow({ item, fresh, now, timezone, today, habit }: InboxRowProps) {
  const theme = useTheme();
  const router = useRouter();
  const link = linkFor(item);
  const Icon = ICONS[item.type] ?? Bell;

  return (
    <Card>
      <View style={styles.row}>
        <Pressable
          accessibilityRole={link ? 'link' : 'text'}
          accessibilityLabel={`${fresh ? 'New. ' : ''}${item.title}. ${item.body}`}
          disabled={!link}
          onPress={() => link && router.push(link)}>
          {({ pressed }) => (
            <View style={[styles.summary, { opacity: pressed ? 0.7 : 1 }]}>
              {item.actor ? (
                <Character
                  kind={item.actor.character_kind as CharacterKind}
                  color={item.actor.character_color as AccentName}
                  size={44}
                  animated={false}
                />
              ) : (
                <View
                  style={[
                    styles.icon,
                    { borderColor: theme.outline, backgroundColor: theme.surfaceAlt },
                  ]}>
                  <Icon size={20} color={theme.text} strokeWidth={2.5} />
                </View>
              )}
              <View style={styles.text}>
                <AppText variant="bodyBold">{item.title}</AppText>
                <AppText variant="body">{item.body}</AppText>
                <AppText variant="small" soft>
                  {timeAgo(item.created_at, now, timezone)}
                </AppText>
              </View>
              {fresh ? (
                <View
                  style={[styles.dot, { borderColor: theme.outline }]}
                  accessibilityElementsHidden
                  importantForAccessibility="no"
                />
              ) : null}
            </View>
          )}
        </Pressable>

        {isAboutOwnHabits(item.type) && habit ? (
          <HabitActions
            habit={habit}
            nudge={item.nudge}
            // A nudge names its day; an alert is about the day it was sent.
            date={item.nudge?.local_date ?? localDateIn(timezone, new Date(item.created_at))}
            today={today}
          />
        ) : null}
      </View>
    </Card>
  );
}

/**
 * What the person can do about a habit they were told is open: finish it or,
 * if a friend nudged them, say they are on it.
 */
function HabitActions({
  habit,
  nudge,
  date,
  today,
}: {
  habit: HabitWithProgress;
  nudge: InboxItem['nudge'];
  /** The day the notification is about. */
  date: LocalDate;
  today: LocalDate;
}) {
  const router = useRouter();
  const reply = useReplyToNudge();
  const checkIn = useCheckIn(today);

  // Once that day is over there is nothing left to do about it.
  if (date !== today) return null;
  if (!statusOn(habit, habit.checkins, today).due) {
    return (
      <AppText variant="label" color={palette.leafDeep}>
        Done for today
      </AppText>
    );
  }

  const failure = reply.error ?? checkIn.error;
  return (
    <View style={styles.actions}>
      <View style={styles.buttons}>
        <Button
          label={habit.kind === 'count' ? 'Log it' : 'Mark done'}
          tone="leaf"
          onPress={() => {
            // An amount is entered on Today; a plain habit is ticked right here.
            if (habit.kind === 'count') router.push('/');
            else checkIn.mutate({ habit, date: today });
          }}
        />
        {nudge ? (
          <Button
            label={nudge.replied_at ? 'You said: On it' : reply.isPending ? 'Sending...' : 'On it'}
            tone="plain"
            disabled={!!nudge.replied_at || reply.isPending}
            onPress={() => reply.mutate(nudge.id)}
          />
        ) : null}
      </View>
      {failure ? (
        <AppText variant="small" color={palette.coralDeep} accessibilityRole="alert">
          {messageOf(failure, 'That did not go through. Check your connection and try again.')}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  problem: {
    gap: space.md,
  },
  list: {
    gap: space.md,
  },
  row: {
    gap: space.md,
  },
  summary: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
  },
  icon: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    borderWidth: border.width,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  dot: {
    width: 14,
    height: 14,
    marginTop: space.xs,
    borderRadius: 7,
    borderWidth: 1.5,
    backgroundColor: palette.coral,
  },
  actions: {
    gap: space.sm,
  },
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.md,
  },
});
