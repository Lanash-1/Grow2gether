import { useRef, useState, type ComponentRef } from 'react';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Character } from '@/characters/character';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { TextField } from '@/components/ui/text-field';
import { signOut } from '@/features/auth/actions';
import { useSession } from '@/features/auth/session';
import { useCreateProfile } from '@/features/profile/api';
import { accents, border, palette, space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

const COLORS: AccentName[] = ['leaf', 'sun', 'coral', 'sky', 'grape', 'pink'];
const COLOR_LABELS: Record<AccentName, string> = {
  leaf: 'Green',
  sun: 'Yellow',
  coral: 'Red',
  sky: 'Blue',
  grape: 'Purple',
  pink: 'Pink',
};

export default function OnboardingScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const auth = useSession();
  const createProfile = useCreateProfile();

  const user = auth.status === 'signed_in' ? auth.session.user : undefined;
  const googleName = user?.user_metadata?.full_name ?? user?.user_metadata?.name;

  const nameField = useRef<ComponentRef<typeof TextInput>>(null);
  const [color, setColor] = useState<AccentName>('leaf');
  const [buddyName, setBuddyName] = useState('');
  const [displayName, setDisplayName] = useState(typeof googleName === 'string' ? googleName : '');

  const canSubmit =
    !!user && buddyName.trim().length > 0 && displayName.trim().length > 0 && !createProfile.isPending;

  function submit() {
    if (!user) return;
    createProfile.mutate({
      userId: user.id,
      displayName: displayName.trim(),
      characterKind: 'sprout',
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
              Meet your buddy
            </AppText>
            <AppText variant="body" soft center>
              It celebrates when you show up and worries when you do not. Your circle sees it too.
            </AppText>
          </View>

          <Card>
            <View style={styles.stage}>
              <Character
                color={color}
                mood={buddyName.trim() ? 'cheering' : 'idle'}
                size={180}
                label={buddyName.trim() || 'Your buddy'}
              />
              <View style={styles.swatches} accessibilityRole="radiogroup">
                {COLORS.map((c) => {
                  const selected = c === color;
                  return (
                    <Pressable
                      key={c}
                      accessibilityRole="radio"
                      accessibilityLabel={COLOR_LABELS[c]}
                      accessibilityState={{ selected }}
                      onPress={() => setColor(c)}
                      hitSlop={6}
                      style={[
                        styles.swatch,
                        {
                          backgroundColor: accents[c].face,
                          borderColor: theme.outline,
                          borderWidth: selected ? 4 : border.width,
                          transform: [{ scale: selected ? 1.15 : 1 }],
                        },
                      ]}
                    />
                  );
                })}
              </View>
            </View>
          </Card>

          <TextField
            label="Buddy's name"
            placeholder="Sprouty, Leafy, Mr. Bean..."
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
            <AppText variant="small" center color={palette.coralDeep} accessibilityRole="alert">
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
  stage: {
    alignItems: 'center',
    gap: space.lg,
    paddingVertical: space.md,
  },
  swatches: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: space.md,
  },
  swatch: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
  },
});
