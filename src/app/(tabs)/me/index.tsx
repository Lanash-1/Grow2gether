import { Link } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Character } from '@/characters/character';
import type { CharacterKind } from '@/characters/types';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Screen } from '@/components/ui/screen';
import { signOut } from '@/features/auth/actions';
import { useUserId } from '@/features/auth/session';
import { useHeldCheckIns } from '@/features/habits/api';
import { useMyProfile } from '@/features/profile/api';
import { LevelMeter } from '@/features/profile/level-meter';
import { space, type AccentName } from '@/theme/tokens';

export default function MeScreen() {
  const userId = useUserId();
  const { data: profile } = useMyProfile(userId);
  // Check-ins made without a connection and not sent yet. Signing out drops them.
  const held = useHeldCheckIns();
  const [asking, setAsking] = useState(false);

  if (!profile) return <Screen title="Me" />;

  const leave = () => signOut().catch(() => {});

  return (
    <Screen title="Me" subtitle="Your buddy, your level and your settings.">
      <Card>
        <View style={styles.hero}>
          <Character
            kind={profile.character_kind as CharacterKind}
            color={profile.character_color as AccentName}
            size={150}
            label={profile.character_name}
          />
          <View style={styles.names}>
            <AppText variant="title" center>
              {profile.character_name}
            </AppText>
            <AppText variant="body" soft center>
              {profile.display_name}
            </AppText>
          </View>

          <LevelMeter xp={profile.xp} />
        </View>
      </Card>

      <View style={styles.actions}>
        <Link href="/me/buddy" asChild>
          <Button label="Change buddy" tone="grape" />
        </Link>
        <Link href="/habits" asChild>
          <Button label="My habits" tone="leaf" />
        </Link>
        <Link href="/me/xp" asChild>
          <Button label="XP history" tone="sun" />
        </Link>
        <Link href="/me/notifications" asChild>
          <Button label="Notifications" tone="coral" />
        </Link>
        {__DEV__ ? (
          <Link href="/dev/characters" asChild>
            <Button label="Character gallery" tone="sky" />
          </Link>
        ) : null}
        <Button
          label="Sign out"
          tone="plain"
          onPress={() => (held > 0 ? setAsking(true) : leave())}
        />
      </View>

      <View style={styles.actions}>
        <Link href="/privacy" asChild>
          <Button label="Privacy" tone="plain" />
        </Link>
        <Link href="/delete-account" asChild>
          <Button label="Delete account" tone="plain" />
        </Link>
      </View>

      <Dialog
        visible={asking}
        title="Sign out before they are sent?"
        body={
          held === 1
            ? '1 check-in change is still waiting for a connection. Signing out now loses it.'
            : `${held} check-in changes are still waiting for a connection. Signing out loses them.`
        }
        confirmLabel="Sign out anyway"
        tone="coral"
        onConfirm={leave}
        onCancel={() => setAsking(false)}
      />
    </Screen>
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
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.md,
  },
});
