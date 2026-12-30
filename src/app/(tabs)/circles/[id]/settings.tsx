import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Screen } from '@/components/ui/screen';
import { ToggleRow } from '@/components/ui/toggle-row';
import { useUserId } from '@/features/auth/session';
import {
  useCircle,
  useDeleteCircle,
  useLeaveCircle,
  useResetInviteCode,
  useUpdateCircle,
} from '@/features/circles/api';
import { CircleForm } from '@/features/circles/circle-form';
import { CircleUnavailable } from '@/features/circles/circle-unavailable';
import { useCircleMutes, useSetCircleMuted } from '@/features/notifications/api';
import { messageOf } from '@/lib/errors';
import { space, type AccentName } from '@/theme/tokens';

type Confirming = 'reset' | 'leave' | 'delete' | null;

export default function CircleSettingsScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const userId = useUserId();
  const { circle, isPending } = useCircle(id);

  const updateCircle = useUpdateCircle(id);
  const resetCode = useResetInviteCode();
  const leaveCircle = useLeaveCircle();
  const deleteCircle = useDeleteCircle();
  const { data: mutes } = useCircleMutes();
  const setMuted = useSetCircleMuted();
  const [confirming, setConfirming] = useState<Confirming>(null);
  const [saved, setSaved] = useState(false);
  // Once the person has left or deleted the circle, show nothing while navigating away.
  const [gone, setGone] = useState(false);

  if (isPending || gone) return <Screen title="" back="/circles" />;
  if (!circle) return <CircleUnavailable />;

  const isOwner = circle.owner_id === userId;
  const alone = circle.members.length === 1;
  const action = { reset: resetCode, leave: leaveCircle, delete: deleteCircle, none: null }[
    confirming ?? 'none'
  ];

  function open(which: Exclude<Confirming, null>) {
    resetCode.reset();
    leaveCircle.reset();
    deleteCircle.reset();
    setConfirming(which);
  }

  function confirm() {
    if (!circle || !action) return;
    const leaving = confirming !== 'reset';
    action.mutate(circle.id, {
      onSuccess: () => {
        setConfirming(null);
        if (leaving) {
          setGone(true);
          router.replace('/circles');
        }
      },
    });
  }

  const dialog = {
    reset: {
      title: 'Reset the invite code?',
      body: 'The current link, code and QR code stop working at once. People already in the circle are not affected.',
      confirmLabel: 'Reset code',
      tone: 'sun' as AccentName,
    },
    leave: {
      title: `Leave ${circle.name}?`,
      body: 'You lose access to this circle, and what you shared here disappears from it. You can rejoin with an invite.',
      confirmLabel: 'Leave',
      tone: 'coral' as AccentName,
    },
    delete: {
      title: `Delete ${circle.name}?`,
      body: 'The circle and everything in it is removed for every member. This cannot be undone.',
      confirmLabel: 'Delete circle',
      tone: 'coral' as AccentName,
    },
  }[confirming ?? 'reset'];

  return (
    <Screen title="Circle settings" subtitle={circle.name} back={`/circles/${circle.id}`}>
      {isOwner ? (
        <>
          <CircleForm
            initial={{ name: circle.name, emoji: circle.emoji, color: circle.color as AccentName }}
            submitLabel={updateCircle.isPending ? 'Saving...' : saved ? 'Saved' : 'Save changes'}
            busy={updateCircle.isPending}
            error={updateCircle.isError ? messageOf(updateCircle.error) : null}
            onSubmit={(details) => {
              setSaved(false);
              updateCircle.mutate(details, { onSuccess: () => setSaved(true) });
            }}
          />

          <Section
            title="Invite code"
            body="Reset the code if the invite reached someone it should not have.">
            <Button label="Reset invite code" tone="plain" onPress={() => open('reset')} />
          </Section>
        </>
      ) : null}

      <Card>
        <View style={styles.section}>
          <ToggleRow
            label="Mute this circle"
            description="No pushes from this circle. What happens here still reaches your inbox."
            value={!!mutes?.includes(circle.id)}
            disabled={!mutes}
            onChange={(muted) => setMuted.mutate({ circleId: circle.id, muted })}
          />
          {setMuted.isError ? (
            <AppText variant="small" soft accessibilityRole="alert">
              {messageOf(setMuted.error, 'Could not save that. Try again.')}
            </AppText>
          ) : null}
        </View>
      </Card>

      {isOwner && !alone ? (
        <Section
          title="Leave circle"
          body="You own this circle. To leave, first make someone else the owner from the member list.">
          {null}
        </Section>
      ) : isOwner ? null : (
        <Section title="Leave circle" body="What you shared here disappears from the circle.">
          <Button label="Leave circle" tone="coral" onPress={() => open('leave')} />
        </Section>
      )}

      {isOwner ? (
        <Section title="Delete circle" body="Removes the circle for everyone in it.">
          <Button label="Delete circle" tone="coral" onPress={() => open('delete')} />
        </Section>
      ) : null}

      <Dialog
        visible={confirming !== null}
        {...dialog}
        busy={action?.isPending}
        error={action?.isError ? messageOf(action.error) : null}
        onConfirm={confirm}
        onCancel={() => setConfirming(null)}
      />
    </Screen>
  );
}

function Section({
  title,
  body,
  children,
}: {
  title: string;
  body: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <View style={styles.section}>
        <AppText variant="heading" accessibilityRole="header">
          {title}
        </AppText>
        <AppText variant="body" soft>
          {body}
        </AppText>
        {children}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: space.md,
  },
});
