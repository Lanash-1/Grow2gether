import { useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { ToggleRow } from '@/components/ui/toggle-row';
import { useCircles } from '@/features/circles/api';
import { CircleBadge } from '@/features/circles/circle-badge';
import {
  useCircleMutes,
  useSetCircleMuted,
  useSettings,
  useUpdateSettings,
} from '@/features/notifications/api';
import { usePushStatus, useTurnOnPush, type PushStatus } from '@/features/notifications/push';
import { messageOf } from '@/lib/errors';
import { clockTime, parseTime } from '@/lib/times';
import { palette, space, type AccentName } from '@/theme/tokens';

const ON_WEB = Platform.OS === 'web';

/** What to tell the person about pushes on the device in their hand. */
const DEVICE: Record<PushStatus, string> = ON_WEB
  ? {
      on: 'Notifications are on for this browser.',
      off: 'Turn on notifications to hear about nudges as they happen, even with this tab closed.',
      blocked:
        'Notifications are blocked for Grow2gether. Allow them in this site’s settings, next to the address bar, then reload.',
      unavailable:
        'This browser cannot get push notifications here. They need a regular (not private) window, and on an iPhone the app added to the Home Screen. Your inbox still shows everything.',
    }
  : {
      on: 'Notifications are on for this device.',
      off: 'Turn on notifications to hear about nudges as they happen.',
      blocked: 'Notifications are blocked for Grow2gether. Allow them in your device settings.',
      unavailable:
        'Push notifications are not available on this device yet. Your inbox still shows everything.',
    };

/** A switch on this screen, covering one or more kinds of notification. */
type Group = { label: string; description: string; types: string[] };

const REMINDERS: Group = {
  label: 'Habit reminders',
  description: 'At the times you set on a habit, while it is still open.',
  types: ['reminder'],
};

const END_OF_DAY: Group = {
  label: 'End-of-day summary',
  description: 'One message listing what is still open.',
  types: ['end_of_day'],
};

const AT_RISK: Group = {
  label: 'Streaks at risk',
  description: 'At 22:00, when a streak of three or more ends unless today is done.',
  types: ['streak_at_risk'],
};

const FROM_CIRCLES: Group[] = [
  {
    label: 'Nudges',
    description: 'When someone nudges you, or answers your nudge.',
    types: ['nudge', 'nudge_reply'],
  },
  {
    label: 'Chat',
    description: 'New messages in a circle, gathered into one notice until you read them.',
    types: ['chat'],
  },
  {
    label: 'Reactions and comments',
    description: 'When someone responds to something you posted.',
    types: ['reaction', 'comment'],
  },
  {
    label: 'Milestones',
    description: 'When someone in your circles reaches a streak milestone or achieves a goal.',
    types: ['friend_milestone'],
  },
  {
    label: 'Challenges',
    description: 'When a challenge starts, and when you are the last one still to do today\'s.',
    types: ['new_challenge', 'last_one_pending'],
  },
  {
    label: 'Weekly recap',
    description: 'On Monday morning, how last week went in each circle.',
    types: ['weekly_recap'],
  },
  {
    label: 'New members',
    description: 'When someone joins one of your circles.',
    types: ['member_joined'],
  },
];

export default function NotificationSettingsScreen() {
  const { data: settings } = useSettings();
  const update = useUpdateSettings();
  const { data: circles } = useCircles();
  const { data: mutes } = useCircleMutes();
  const setMuted = useSetCircleMuted();
  const { data: push } = usePushStatus();
  const turnOnPush = useTurnOnPush();

  if (!settings) return <Screen title="Notifications" back="/me" />;

  const failure = update.error ?? setMuted.error;

  const muted = settings.muted_types;
  const isOn = (group: Group) => !group.types.some((type) => muted.includes(type));

  function toggle(group: Group) {
    return (
      <ToggleRow
        key={group.label}
        label={group.label}
        description={group.description}
        value={isOn(group)}
        onChange={(on) => {
          const others = muted.filter((type) => !group.types.includes(type));
          update.mutate({ mutedTypes: on ? others : [...others, ...group.types] });
        }}
      />
    );
  }

  return (
    <Screen
      title="Notifications"
      subtitle="Choose what you hear about, and when."
      back="/me">
      {failure ? (
        <AppText variant="small" color={palette.coralDeep} accessibilityRole="alert">
          {messageOf(failure, 'Could not save that. Check your connection and try again.')}
        </AppText>
      ) : null}

      {push ? (
        <Card>
          <View style={styles.section}>
            <AppText variant="heading" accessibilityRole="header">
              {ON_WEB ? 'This browser' : 'This device'}
            </AppText>
            <AppText variant="body" soft>
              {DEVICE[push]}
            </AppText>
            {push === 'off' ? (
              <Button
                label={turnOnPush.isPending ? 'Asking...' : 'Turn on notifications'}
                tone="leaf"
                disabled={turnOnPush.isPending}
                onPress={() => turnOnPush.mutate()}
              />
            ) : push === 'blocked' && !ON_WEB ? (
              <Button
                label="Open settings"
                tone="plain"
                onPress={() => Linking.openSettings().catch(() => {})}
              />
            ) : null}
          </View>
        </Card>
      ) : null}

      <Card>
        <View style={styles.section}>
          <View style={styles.heading}>
            <AppText variant="heading" accessibilityRole="header">
              Your habits
            </AppText>
            <AppText variant="small" soft>
              Switched off, these are not sent at all.
            </AppText>
          </View>
          {toggle(REMINDERS)}
          {toggle(END_OF_DAY)}
          {isOn(END_OF_DAY) ? (
            <View style={styles.times}>
              <TimeField
                key={`day-${settings.end_of_day_time}`}
                label="Send it at"
                stored={settings.end_of_day_time}
                placeholder="e.g. 20:00"
                onChange={(time) => update.mutate({ endOfDayTime: time })}
              />
              <View style={styles.time} />
            </View>
          ) : null}
          {toggle(AT_RISK)}
        </View>
      </Card>

      <Card>
        <View style={styles.section}>
          <View style={styles.heading}>
            <AppText variant="heading" accessibilityRole="header">
              Your circles
            </AppText>
            <AppText variant="small" soft>
              Switched off, these still land in your inbox.
            </AppText>
          </View>
          {FROM_CIRCLES.map(toggle)}
        </View>
      </Card>

      <Card>
        <View style={styles.section}>
          <AppText variant="heading" accessibilityRole="header">
            Quiet hours
          </AppText>
          <ToggleRow
            label="Pause pushes overnight"
            description="Nothing is pushed during these hours, except reminders you set on your own habits."
            value={settings.quiet_hours}
            onChange={(on) => update.mutate({ quietHours: on })}
          />
          {settings.quiet_hours ? (
            <View style={styles.times}>
              <TimeField
                key={`start-${settings.quiet_start}`}
                label="From"
                stored={settings.quiet_start}
                onChange={(time) => update.mutate({ quietStart: time })}
              />
              <TimeField
                key={`end-${settings.quiet_end}`}
                label="Until"
                stored={settings.quiet_end}
                onChange={(time) => update.mutate({ quietEnd: time })}
              />
            </View>
          ) : null}
        </View>
      </Card>

      {circles && circles.length > 0 ? (
        <Card>
          <View style={styles.section}>
            <View style={styles.heading}>
              <AppText variant="heading" accessibilityRole="header">
                Mute a circle
              </AppText>
              <AppText variant="small" soft>
                A muted circle sends you no pushes.
              </AppText>
            </View>
            {circles.map((circle) => (
              <ToggleRow
                key={circle.id}
                label={circle.name}
                leading={
                  <CircleBadge emoji={circle.emoji} color={circle.color as AccentName} size={40} />
                }
                value={!!mutes?.includes(circle.id)}
                disabled={!mutes}
                onChange={(muted) => setMuted.mutate({ circleId: circle.id, muted })}
              />
            ))}
          </View>
        </Card>
      ) : null}
    </Screen>
  );
}

/** A time of day, typed as HH:MM and saved when the person leaves the field. */
function TimeField({
  label,
  stored,
  placeholder = 'e.g. 22:30',
  onChange,
}: {
  label: string;
  /** The saved time, as `HH:MM:SS`. */
  stored: string;
  placeholder?: string;
  onChange: (time: string) => void;
}) {
  const [text, setText] = useState(clockTime(stored));
  const [invalid, setInvalid] = useState(false);

  function save() {
    const time = parseTime(text);
    setInvalid(time === null);
    if (time === null) return;
    setText(time);
    if (time !== clockTime(stored)) onChange(time);
  }

  return (
    <View style={styles.time}>
      <TextField
        label={label}
        value={text}
        onChangeText={(value) => {
          setText(value);
          setInvalid(false);
        }}
        onBlur={save}
        onSubmitEditing={save}
        placeholder={placeholder}
        keyboardType="numbers-and-punctuation"
        returnKeyType="done"
        maxLength={5}
        error={invalid ? 'Use a time such as 22:30' : undefined}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: space.md,
  },
  heading: {
    gap: space.xs,
  },
  times: {
    flexDirection: 'row',
    gap: space.md,
  },
  time: {
    flex: 1,
  },
});
