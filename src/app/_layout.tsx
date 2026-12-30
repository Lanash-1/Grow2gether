import { Fredoka_600SemiBold, Fredoka_700Bold } from '@expo-google-fonts/fredoka';
import { Nunito_600SemiBold, Nunito_700Bold, Nunito_800ExtraBold } from '@expo-google-fonts/nunito';
import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { Button } from '@/components/ui/button';
import { StatusScreen } from '@/components/ui/status-screen';
import { SessionProvider, useSession } from '@/features/auth/session';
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
          <ThemeProvider value={navTheme}>
            <StatusBar style={theme.scheme === 'dark' ? 'light' : 'dark'} />
            <RootNavigator />
          </ThemeProvider>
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

  if (auth.status === 'loading' || (userId && profile.isPending)) {
    return <StatusScreen mood="idle" title="Waking up..." />;
  }
  if (userId && profile.isError) {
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

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.bg } }}>
      <Stack.Protected guard={!signedOut && onboarded}>
        <Stack.Screen name="(tabs)" />
      </Stack.Protected>
      <Stack.Protected guard={signedOut}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
      <Stack.Protected guard={!signedOut && !onboarded}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={__DEV__}>
        <Stack.Screen name="dev/characters" />
      </Stack.Protected>
      {/* Open to everyone, so an invite link works before sign-in. */}
      <Stack.Screen name="join/[code]" />
    </Stack>
  );
}
