import { Link } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Character } from '@/characters/character';
import type { CharacterKind } from '@/characters/types';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { signOut } from '@/features/auth/actions';
import { useUserId } from '@/features/auth/session';
import { useMyProfile } from '@/features/profile/api';
import { LevelMeter } from '@/features/profile/level-meter';
import { space, type AccentName } from '@/theme/tokens';

export default function MeScreen() {
  const userId = useUserId();
  const { data: profile } = useMyProfile(userId);

  if (!profile) return <Screen title="Me" />;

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
        <Button label="Sign out" tone="plain" onPress={() => signOut().catch(() => {})} />
      </View>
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
