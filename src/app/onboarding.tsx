import { useRef, useState, type ComponentRef } from 'react';
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CHARACTERS } from '@/characters/defs';
import type { CharacterKind } from '@/characters/types';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { signOut } from '@/features/auth/actions';
import { useSession } from '@/features/auth/session';
import { useCreateProfile } from '@/features/profile/api';
import { BuddyEditor } from '@/features/profile/buddy-editor';
import { usePageTitle } from '@/lib/page-title';
import { space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export default function OnboardingScreen() {
  const theme = useTheme();
  usePageTitle('Choose your buddy');
  const insets = useSafeAreaInsets();
  const auth = useSession();
  const createProfile = useCreateProfile();

  const user = auth.status === 'signed_in' ? auth.session.user : undefined;
  const googleName = user?.user_metadata?.full_name ?? user?.user_metadata?.name;

  const nameField = useRef<ComponentRef<typeof TextInput>>(null);
  const [kind, setKind] = useState<CharacterKind>('sprout');
  // Until the person picks a color, each character comes in its own.
  const [pickedColor, setPickedColor] = useState<AccentName | null>(null);
  const color = pickedColor ?? CHARACTERS[kind].defaultColor;
  const [buddyName, setBuddyName] = useState('');
  const [displayName, setDisplayName] = useState(typeof googleName === 'string' ? googleName : '');

  const canSubmit =
    !!user && buddyName.trim().length > 0 && displayName.trim().length > 0 && !createProfile.isPending;

  function submit() {
    if (!user) return;
    createProfile.mutate({
      userId: user.id,
      displayName: displayName.trim(),
      characterKind: kind,
      characterName: buddyName.trim(),
      characterColor: color,
    });
  }

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={{ flex: 1, backgroundColor: theme.bg, paddingTop: insets.top }}>
      <ScrollView
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingTop: space.xl, paddingBottom: insets.bottom + space.xxl },
        ]}>
        <View style={styles.column}>
          <View style={styles.titles}>
            <AppText variant="display" center accessibilityRole="header">
              Choose your buddy
            </AppText>
            <AppText variant="body" soft center>
              It celebrates when you show up and worries when you do not. Your circle sees it too.
            </AppText>
          </View>

          <BuddyEditor
            kind={kind}
            color={color}
            onKindChange={setKind}
            onColorChange={setPickedColor}
            mood={buddyName.trim() ? 'cheering' : 'idle'}
            name={buddyName.trim()}
          />

          <TextField
            label="Buddy's name"
            placeholder={`What will you call your ${CHARACTERS[kind].name}?`}
            value={buddyName}
            onChangeText={setBuddyName}
            maxLength={24}
            autoCapitalize="words"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => nameField.current?.focus()}
          />
          <TextField
            ref={nameField}
            label="Your name"
            hint="This is how your circle sees you."
            placeholder="Your name"
            value={displayName}
            onChangeText={setDisplayName}
            maxLength={40}
            autoCapitalize="words"
            autoComplete="name"
            returnKeyType="done"
            onSubmitEditing={() => canSubmit && submit()}
          />

          {createProfile.isError ? (
            <AppText variant="small" center tone="danger" accessibilityRole="alert">
              Could not save your buddy. {createProfile.error.message}
            </AppText>
          ) : null}

          <Button
            label={createProfile.isPending ? 'Saving...' : 'Start growing'}
            size="lg"
            block
            disabled={!canSubmit}
            onPress={submit}
          />
          <View style={styles.footer}>
            <Button label="Sign out" tone="plain" onPress={() => signOut().catch(() => {})} />
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: space.lg,
  },
  column: {
    width: '100%',
    maxWidth: 460,
    gap: space.xl,
  },
  titles: {
    gap: space.sm,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
  },
});
