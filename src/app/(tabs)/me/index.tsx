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
import { levelForXp } from '@/features/profile/levels';
import { accents, border, radius, space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export default function MeScreen() {
  const theme = useTheme();
  const userId = useUserId();
  const { data: profile } = useMyProfile(userId);

  if (!profile) return <Screen title="Me" />;

  const level = levelForXp(profile.xp);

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

          <View style={styles.level}>
            <View style={styles.levelRow}>
              <AppText variant="label">
                Level {level.level} · {level.title}
              </AppText>
              <AppText variant="label" soft>
                {profile.xp} XP
              </AppText>
            </View>
            <View
              style={[styles.track, { backgroundColor: theme.surfaceAlt, borderColor: theme.outline }]}
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: 100, now: Math.round(level.progress * 100) }}>
              <View
                style={[
                  styles.fill,
                  { backgroundColor: accents.sun.face, width: `${Math.round(level.progress * 100)}%` },
                ]}
              />
            </View>
            <AppText variant="small" soft>
              {level.xpToNext === null
                ? 'Top level reached.'
                : `${level.xpToNext} XP to the next level.`}
            </AppText>
          </View>
        </View>
      </Card>

      <View style={styles.actions}>
        <Link href="/habits" asChild>
          <Button label="My habits" tone="leaf" />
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
  level: {
    alignSelf: 'stretch',
    gap: space.sm,
  },
  levelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  track: {
    height: 16,
    borderRadius: radius.pill,
    borderWidth: border.width,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.md,
  },
});
