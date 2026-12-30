import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Character } from '@/characters/character';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { StatusScreen } from '@/components/ui/status-screen';
import { useSession } from '@/features/auth/session';
import { useCirclePreview, useJoinCircle } from '@/features/circles/api';
import { CircleBadge } from '@/features/circles/circle-badge';
import {
  appInviteLink,
  formatInviteCode,
  looksLikeInviteCode,
  normalizeInviteCode,
  usePendingInvite,
} from '@/features/circles/invite';
import { useMyProfile } from '@/features/profile/api';
import { messageOf } from '@/lib/errors';
import { usePageTitle } from '@/lib/page-title';
import { space } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

const MAX_MEMBERS = 12;
/** Where the Android app can be installed from, once it is published. */
const ANDROID_APP_URL = process.env.EXPO_PUBLIC_ANDROID_APP_URL;

/**
 * Where an invite link lands. Anyone can open it; joining needs a signed-in
 * person with a profile, so others are sent to sign in first and brought back
 * here afterwards.
 */
export default function JoinByLinkScreen() {
  const theme = useTheme();
  usePageTitle('Join a circle');
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ code: string }>();
  const code = normalizeInviteCode(params.code ?? '');
  // A code of the wrong shape leads nowhere, so nothing is looked up for it.
  const valid = looksLikeInviteCode(code);

  const auth = useSession();
  const userId = auth.status === 'signed_in' ? auth.session.user.id : undefined;
  const profile = useMyProfile(userId);
  const ready = !!profile.data;
  const setPendingInvite = usePendingInvite((state) => state.set);

  const preview = useCirclePreview(code, ready && valid);
  const joinCircle = useJoinCircle();

  // Remember the invite while the person signs in; forget it once they are back.
  useEffect(() => {
    if (auth.status === 'loading' || (userId && profile.isPending)) return;
    setPendingInvite(ready || !valid ? null : code);
  }, [auth.status, userId, profile.isPending, ready, valid, code, setPendingInvite]);

  if (
    auth.status === 'loading' ||
    (userId && profile.isPending) ||
    (ready && valid && preview.isPending)
  ) {
    return <StatusScreen mood="idle" title="Finding the circle..." />;
  }

  const toCircles = () => router.replace('/circles');
  let content;

  if (!valid) {
    // Not worth signing in for: no circle has a code of this shape.
    content = (
      <>
        <Character mood="down" size={140} />
        <AppText variant="heading" center>
          This invite does not work
        </AppText>
        <AppText variant="body" soft center>
          The link looks cut off or mistyped. Ask your friend to send the invite again.
        </AppText>
        <Button
          label={ready ? 'Go to my circles' : 'Go to Grow2gether'}
          center
          onPress={() => router.replace(ready ? '/circles' : '/')}
        />
      </>
    );
  } else if (!ready) {
    content = (
      <>
        <Character mood="cheering" size={160} />
        <AppText variant="display" center accessibilityRole="header">
          You are invited
        </AppText>
        <AppText variant="body" soft center>
          Someone wants you in their circle on Grow2gether, where friends keep each other’s habits
          going.
        </AppText>
        <Card style={styles.card}>
          <View style={styles.circle}>
            <AppText variant="label" soft center>
              INVITE CODE
            </AppText>
            <AppText variant="title" center selectable style={styles.code}>
              {formatInviteCode(code)}
            </AppText>
          </View>
        </Card>
        <Button
          label={userId ? 'Set up my buddy' : 'Sign in to join'}
          size="lg"
          block
          onPress={() => router.replace(userId ? '/onboarding' : '/sign-in')}
        />
        {Platform.OS === 'web' ? <InTheApp code={code} /> : null}
      </>
    );
  } else if (preview.isError) {
    content = (
      <>
        <Character mood="worried" size={140} />
        <AppText variant="heading" center>
          Could not check the invite
        </AppText>
        <AppText variant="body" soft center>
          {messageOf(preview.error)}
        </AppText>
        <Button label="Try again" center onPress={() => preview.refetch()} />
      </>
    );
  } else if (!preview.data) {
    content = (
      <>
        <Character mood="down" size={140} />
        <AppText variant="heading" center>
          This invite does not work
        </AppText>
        <AppText variant="body" soft center>
          The code may have been reset or mistyped. Ask your friend for a new invite.
        </AppText>
        <Button label="Go to my circles" center onPress={toCircles} />
      </>
    );
  } else {
    const circle = preview.data;
    const full = circle.member_count >= MAX_MEMBERS;
    content = (
      <>
        <Card style={styles.card}>
          <View style={styles.circle}>
            <CircleBadge emoji={circle.emoji} color={circle.color} size={84} />
            <AppText variant="title" center>
              {circle.name}
            </AppText>
            <AppText variant="body" soft center>
              {circle.member_count} of {MAX_MEMBERS} members
            </AppText>
          </View>
        </Card>

        {circle.is_member ? (
          <>
            <AppText variant="body" soft center>
              You are already in this circle.
            </AppText>
            <Button label="Open circle" size="lg" block onPress={() => router.replace(`/circles/${circle.id}`)} />
          </>
        ) : full ? (
          <>
            <AppText variant="body" soft center>
              This circle is full. Someone has to leave before you can join.
            </AppText>
            <Button label="Go to my circles" center onPress={toCircles} />
          </>
        ) : (
          <>
            <AppText variant="body" soft center>
              Members see the habits and goals you choose to share with this circle, and nothing
              else.
            </AppText>
            {joinCircle.isError ? (
              <AppText variant="small" center tone="danger" accessibilityRole="alert">
                {messageOf(joinCircle.error)}
              </AppText>
            ) : null}
            <Button
              label={joinCircle.isPending ? 'Joining...' : 'Join circle'}
              size="lg"
              block
              disabled={joinCircle.isPending}
              onPress={() =>
                joinCircle.mutate(code, {
                  onSuccess: (joined) => router.replace(`/circles/${joined.id}`),
                })
              }
            />
            <Button label="Not now" tone="plain" block onPress={toCircles} />
          </>
        )}
      </>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg, marginTop: insets.top }}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xxl }]}>
      <View style={styles.column}>{content}</View>
    </ScrollView>
  );
}

/**
 * For someone who opened the link in a browser: how to carry on in the
 * Android app instead, where reminders and nudges arrive reliably.
 */
function InTheApp({ code }: { code: string }) {
  const onAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
  const open = (url: string) => Linking.openURL(url).catch(() => {});

  return (
    <View style={styles.app}>
      <AppText variant="small" soft center>
        {onAndroid
          ? 'Have the Android app? Open the invite there. If nothing happens, the app is not installed on this phone.'
          : 'Have the Android app? Open it, choose to join a circle and type this code.'}
      </AppText>
      {onAndroid ? (
        <Button
          label="Open in the app"
          tone="sky"
          center
          onPress={() => open(appInviteLink(code))}
        />
      ) : null}
      {ANDROID_APP_URL ? (
        <Button
          label="Get the Android app"
          tone="plain"
          center
          onPress={() => open(ANDROID_APP_URL)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  code: {
    letterSpacing: 3,
  },
  app: {
    alignSelf: 'stretch',
    gap: space.md,
    marginTop: space.sm,
  },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.xl,
  },
  column: {
    width: '100%',
    maxWidth: 420,
    alignItems: 'center',
    gap: space.lg,
  },
  card: {
    alignSelf: 'stretch',
  },
  circle: {
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.md,
  },
});
