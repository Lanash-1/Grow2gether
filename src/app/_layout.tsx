import { Fredoka_600SemiBold, Fredoka_700Bold } from '@expo-google-fonts/fredoka';
import { Nunito_600SemiBold, Nunito_700Bold, Nunito_800ExtraBold } from '@expo-google-fonts/nunito';
import { QueryClientProvider, useIsRestoring } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { Button } from '@/components/ui/button';
import { StatusScreen } from '@/components/ui/status-screen';
import { SessionProvider, useSession } from '@/features/auth/session';
import { SavedData } from '@/features/offline/saved-data';
import { useMyProfile } from '@/features/profile/api';
import { queryClient } from '@/lib/query';
import { palette } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const theme = useTheme();
  const [fontsLoaded, fontError] = useFonts({
    Fredoka_600SemiBold,
    Fredoka_700Bold,
    Nunito_600SemiBold,
    Nunito_700Bold,
    Nunito_800ExtraBold,
  });
  const ready = fontsLoaded || !!fontError;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  const navTheme = useMemo(() => {
    const base = theme.scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: palette.leaf,
        background: theme.bg,
        card: theme.surface,
        text: theme.text,
        border: theme.outline,
      },
    };
  }, [theme]);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: theme.bg }}>
      <QueryClientProvider client={queryClient}>
        <SessionProvider>
          <SavedData>
            <ThemeProvider value={navTheme}>
              <StatusBar style={theme.scheme === 'dark' ? 'light' : 'dark'} />
              <RootNavigator />
            </ThemeProvider>
          </SavedData>
        </SessionProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

/**
 * Chooses which part of the app is reachable: sign-in when signed out,
 * onboarding until a profile exists, and the tabs after that.
 */
function RootNavigator() {
  const theme = useTheme();
  const auth = useSession();
  const userId = auth.status === 'signed_in' ? auth.session.user.id : undefined;
  const profile = useMyProfile(userId);
  // What the device saved for this person is still being read back.
  const restoring = useIsRestoring();

  if (userId && profile.isPending && profile.fetchStatus === 'paused' && !restoring) {
    // No connection, and nothing saved to show instead. It carries on by
    // itself once the connection is back.
    return (
      <StatusScreen
        mood="down"
        title="You are offline"
        body="Grow2gether needs a connection the first time it opens on this device. It will carry on as soon as you are back online."
      />
    );
  }
  if (auth.status === 'loading' || restoring || (userId && profile.isPending)) {
    return <StatusScreen mood="idle" title="Waking up..." />;
  }
  if (userId && profile.isLoadingError) {
    return (
      <StatusScreen
        mood="worried"
        title="Could not load your profile"
        body="Check your connection and try again."
        action={<Button label="Try again" onPress={() => profile.refetch()} />}
      />
    );
  }

  const signedOut = auth.status === 'signed_out';
  const onboarded = !!profile.data;
  // Where someone lands who asks for a part of the app that is closed to
  // them. Named here because the pages open to everyone would otherwise be
  // candidates too.
  const home = signedOut ? 'sign-in' : onboarded ? '(tabs)' : 'onboarding';

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.bg } }}>
      <Stack.Protected guard={!signedOut && onboarded} redirectTo={home}>
        <Stack.Screen name="(tabs)" />
      </Stack.Protected>
      <Stack.Protected guard={signedOut} redirectTo={home}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
      <Stack.Protected guard={!signedOut && !onboarded} redirectTo={home}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={__DEV__}>
        <Stack.Screen name="dev/characters" />
      </Stack.Protected>
      {/* Open to everyone, so an invite link works before sign-in. */}
      <Stack.Screen name="join/[code]" />
      {/* Open to everyone: app stores link to both from outside the app. */}
      <Stack.Screen name="privacy" />
      <Stack.Screen name="delete-account" />
    </Stack>
  );
}
