import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Screen } from '@/components/ui/screen';
import { StatusScreen } from '@/components/ui/status-screen';
import { useDeleteAccount } from '@/features/account/api';
import { GoogleSignIn } from '@/features/auth/google-sign-in';
import { useSession } from '@/features/auth/session';
import { useMyProfile } from '@/features/profile/api';
import { isSupabaseConfigured } from '@/lib/supabase';
import { space } from '@/theme/tokens';

/** What goes, in the order a person would think of it. */
const REMOVED = [
  'Your profile, your buddy, and your XP and level',
  'Your habits and every check-in, with their notes and photos',
  'Your goals, milestones and progress updates',
  'Your chat messages, comments and reactions',
  'Your place in every circle you are in',
];

/**
 * Where a person deletes their account. It is open to everyone, signed in or
 * not, so that it also works as the web page app stores ask for: someone
 * without the app can sign in here and delete their account.
 */
export default function DeleteAccountScreen() {
  const router = useRouter();
  const auth = useSession();
  const userId = auth.status === 'signed_in' ? auth.session.user.id : undefined;
  const profile = useMyProfile(userId);
  const deleteAccount = useDeleteAccount();

  const [asking, setAsking] = useState(false);
  const [done, setDone] = useState(false);
  const [signInError, setSignInError] = useState<string | null>(null);
  // Stable identity: the web button re-renders Google's widget when this changes.
  const showSignInError = useCallback((message: string) => setSignInError(message), []);

  if (done) {
    return (
      <StatusScreen
        mood="down"
        title="Your account is deleted"
        body="Everything of yours is gone from Grow2gether. Thank you for growing with us for a while."
        action={<Button label="Done" tone="plain" onPress={() => router.replace('/')} />}
      />
    );
  }
  if (auth.status === 'loading') return <StatusScreen mood="idle" title="One moment..." />;

  const name = profile.data?.display_name;

  return (
    <Screen
      title="Delete account"
      subtitle="This removes you and everything of yours from Grow2gether."
      back={userId && profile.data ? '/me' : '/'}>
      <Card>
        <View style={styles.section}>
          <AppText variant="heading" accessibilityRole="header">
            What is deleted
          </AppText>
          {REMOVED.map((line) => (
            <View key={line} style={styles.point}>
              <AppText variant="body" soft>
                •
              </AppText>
              <AppText variant="body" soft style={styles.pointText}>
                {line}
              </AppText>
            </View>
          ))}
          <AppText variant="body" soft>
            A circle you own passes to its longest-standing member. If you are the only one in it,
            the circle is deleted too.
          </AppText>
          <AppText variant="bodyBold">This happens straight away and cannot be undone.</AppText>
        </View>
      </Card>

      {userId ? (
        <Card>
          <View style={styles.section}>
            <AppText variant="body">
              {name ? `You are signed in as ${name}.` : 'You are signed in.'}
            </AppText>
            <Button
              label="Delete my account"
              tone="coral"
              onPress={() => {
                deleteAccount.reset();
                setAsking(true);
              }}
            />
          </View>
        </Card>
      ) : (
        <Card>
          <View style={styles.section}>
            <AppText variant="heading" accessibilityRole="header">
              Sign in first
            </AppText>
            <AppText variant="body" soft>
              Sign in with the Google account you use for Grow2gether, so we know which account to
              delete. You stay on this page.
            </AppText>
            {isSupabaseConfigured ? (
              <View style={styles.signIn}>
                <GoogleSignIn onError={showSignInError} />
              </View>
            ) : null}
            {signInError ? (
              <AppText variant="small" tone="danger" accessibilityRole="alert">
                {signInError}
              </AppText>
            ) : null}
          </View>
        </Card>
      )}

      <Dialog
        visible={asking}
        title="Delete your account for good?"
        body="Your habits, check-ins, photos, goals and messages are deleted now. There is no way to get them back."
        confirmLabel={deleteAccount.isPending ? 'Deleting...' : 'Delete forever'}
        tone="coral"
        busy={deleteAccount.isPending}
        error={
          deleteAccount.isError
            ? 'Could not delete your account. Check your connection and try again.'
            : null
        }
        onConfirm={() =>
          deleteAccount.mutate(undefined, {
            onSuccess: () => {
              setAsking(false);
              setDone(true);
            },
          })
        }
        onCancel={() => setAsking(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: space.md,
  },
  point: {
    flexDirection: 'row',
    gap: space.sm,
  },
  pointText: {
    flex: 1,
  },
  signIn: {
    // Matches the width of the button Google renders on the web.
    width: 280,
    maxWidth: '100%',
  },
});
