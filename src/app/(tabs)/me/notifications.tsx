import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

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

/** What to tell the person about pushes on the device in their hand. */
const DEVICE: Record<PushStatus, string> = {
  on: 'Notifications are on for this device.',
  off: 'Turn on notifications to hear about nudges as they happen.',
  blocked: 'Notifications are blocked for Grow2gether. Allow them in your device settings.',
  unavailable:
    'Push notifications are not available on this device yet. Your inbox still shows everything.',
};

/** The switches on this screen, each covering one or more kinds of notification. */
const GROUPS = [
  {
    label: 'Nudges',
    description: 'When someone nudges you, or answers your nudge.',
    types: ['nudge', 'nudge_reply'],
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

  function setGroup(types: string[], on: boolean) {
    if (!settings) return;
    const others = settings.muted_types.filter((type) => !types.includes(type));
    update.mutate({ mutedTypes: on ? others : [...others, ...types] });
  }

  return (
    <Screen
      title="Notifications"
      subtitle="Choose what is pushed to you. Everything still lands in your inbox."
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
              This device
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
            ) : push === 'blocked' ? (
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
          <AppText variant="heading" accessibilityRole="header">
            Push notifications
          </AppText>
          {GROUPS.map((group) => (
            <ToggleRow
              key={group.label}
              label={group.label}
              description={group.description}
              value={!group.types.some((type) => settings.muted_types.includes(type))}
              onChange={(on) => setGroup(group.types, on)}
            />
          ))}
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
  onChange,
}: {
  label: string;
  /** The saved time, as `HH:MM:SS`. */
  stored: string;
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
        placeholder="e.g. 22:30"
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
