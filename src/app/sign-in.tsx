import { Link } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Character } from '@/characters/character';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { signInAsTestUser } from '@/features/auth/actions';
import { GoogleSignIn } from '@/features/auth/google-sign-in';
import { usePageTitle } from '@/lib/page-title';
import { isSupabaseConfigured } from '@/lib/supabase';
import { space } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export default function SignInScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  usePageTitle('Sign in');

  // Stable identity: the web button re-renders Google's widget when this changes.
  const showError = useCallback((message: string) => setError(message), []);

  async function continueAsTestUser() {
    setBusy(true);
    setError(null);
    try {
      await signInAsTestUser();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not sign in.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg, marginTop: insets.top }}
      contentContainerStyle={[
        styles.content,
        { paddingTop: space.xxl, paddingBottom: insets.bottom + space.xxl },
      ]}>
      <View style={styles.column}>
        <View style={styles.cast} accessible accessibilityRole="image" accessibilityLabel="Buddies">
          <Character kind="drop" mood="idle" size={76} />
          <Character kind="sprout" mood="cheering" size={160} />
          <Character kind="nova" mood="celebrating" size={76} />
        </View>
        <View style={styles.titles}>
          <AppText variant="display" center accessibilityRole="header">
            Grow2gether
          </AppText>
          <AppText variant="body" soft center>
            Build habits with the people who will not let you skip them.
          </AppText>
        </View>

        {isSupabaseConfigured ? (
          <View style={styles.actions}>
            <GoogleSignIn onError={showError} />
            {__DEV__ ? (
              <Button
                label="Continue as test user"
                tone="sky"
                block
                disabled={busy}
                onPress={continueAsTestUser}
              />
            ) : null}
          </View>
        ) : (
          <AppText variant="body" center tone="danger">
            The backend is not configured. Copy .env.example to .env.local and fill it in.
          </AppText>
        )}

        {error ? (
          <AppText variant="small" center tone="danger" accessibilityRole="alert">
            {error}
          </AppText>
        ) : null}

        <Link href="/privacy" asChild>
          <Button label="How your data is handled" tone="plain" center />
        </Link>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  cast: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.xl,
  },
  column: {
    width: '100%',
    maxWidth: 420,
    alignItems: 'center',
    gap: space.xl,
  },
  titles: {
    gap: space.sm,
  },
  actions: {
    // Matches the width of the button Google renders on the web.
    width: 280,
    gap: space.lg,
  },
});
