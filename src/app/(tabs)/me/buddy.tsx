import { useRouter } from 'expo-router';
import { useState } from 'react';

import type { CharacterKind } from '@/characters/types';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { useUserId } from '@/features/auth/session';
import { useMyProfile, useUpdateProfile, type Profile } from '@/features/profile/api';
import { BuddyEditor } from '@/features/profile/buddy-editor';
import { palette, type AccentName } from '@/theme/tokens';

/** Where a person changes their buddy, its name and their own. */
export default function BuddyScreen() {
  const userId = useUserId();
  const { data: profile } = useMyProfile(userId);

  if (!profile) return <Screen title="Your buddy" back="/me" />;
  // Keyed by the profile, so the form starts from whatever is saved.
  return <BuddyForm key={profile.id} profile={profile} />;
}

function BuddyForm({ profile }: { profile: Profile }) {
  const router = useRouter();
  const update = useUpdateProfile();

  const [kind, setKind] = useState(profile.character_kind as CharacterKind);
  const [color, setColor] = useState(profile.character_color as AccentName);
  const [buddyName, setBuddyName] = useState(profile.character_name);
  const [displayName, setDisplayName] = useState(profile.display_name);

  const changed =
    kind !== profile.character_kind ||
    color !== profile.character_color ||
    buddyName.trim() !== profile.character_name ||
    displayName.trim() !== profile.display_name;
  const canSave =
    changed && buddyName.trim().length > 0 && displayName.trim().length > 0 && !update.isPending;

  function save() {
    update.mutate(
      {
        userId: profile.id,
        displayName: displayName.trim(),
        characterKind: kind,
        characterName: buddyName.trim(),
        characterColor: color,
      },
      { onSuccess: () => router.dismissTo('/me') },
    );
  }

  return (
    <Screen title="Your buddy" subtitle="Your circles see whatever you choose here." back="/me">
      <BuddyEditor
        kind={kind}
        color={color}
        onKindChange={setKind}
        onColorChange={setColor}
        mood={changed ? 'cheering' : 'idle'}
        name={buddyName.trim()}
      />

      <TextField
        label="Buddy's name"
        value={buddyName}
        onChangeText={setBuddyName}
        maxLength={24}
        autoCapitalize="words"
      />
      <TextField
        label="Your name"
        hint="This is how your circles see you."
        value={displayName}
        onChangeText={setDisplayName}
        maxLength={40}
        autoCapitalize="words"
        autoComplete="name"
      />

      {update.isError ? (
        <AppText variant="small" center color={palette.coralDeep} accessibilityRole="alert">
          Could not save your changes. {update.error.message}
        </AppText>
      ) : null}

      <Button
        label={update.isPending ? 'Saving...' : 'Save'}
        size="lg"
        block
        disabled={!canSave}
        onPress={save}
      />
    </Screen>
  );
}
