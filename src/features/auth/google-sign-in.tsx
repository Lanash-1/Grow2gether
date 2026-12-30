import {
  GoogleSignin,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import { useState } from 'react';
import Svg, { Path } from 'react-native-svg';

import { Button } from '@/components/ui/button';
import { getSupabase } from '@/lib/supabase';

const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

// The ID token is issued for the web client ID, which is the audience Supabase checks.
GoogleSignin.configure({ webClientId });

export type GoogleSignInProps = {
  /** Called with a message to show when sign-in fails. */
  onError: (message: string) => void;
};

/** Native Google account picker; exchanges the ID token for a Supabase session. */
export function GoogleSignIn({ onError }: GoogleSignInProps) {
  const [busy, setBusy] = useState(false);

  async function signIn() {
    setBusy(true);
    try {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const response = await GoogleSignin.signIn();
      if (!isSuccessResponse(response)) return; // The person closed the picker.

      const { idToken } = response.data;
      if (!idToken) {
        onError('Google did not return a sign-in token. Please try again.');
        return;
      }
      const { error } = await getSupabase().auth.signInWithIdToken({
        provider: 'google',
        token: idToken,
      });
      if (error) onError(error.message);
    } catch (error) {
      onError(describe(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button
      label="Continue with Google"
      tone="plain"
      block
      icon={<GoogleLogo />}
      disabled={busy}
      onPress={signIn}
    />
  );
}

/** Google's "G" mark, as its sign-in branding rules require on the button. */
function GoogleLogo() {
  return (
    <Svg width={20} height={20} viewBox="0 0 48 48" accessible={false}>
      <Path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <Path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <Path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <Path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </Svg>
  );
}

/** Forget the chosen Google account so the picker shows again next time. */
export async function signOutOfGoogle(): Promise<void> {
  try {
    await GoogleSignin.signOut();
  } catch {
    // Not signed in with Google on this device; nothing to forget.
  }
}

function describe(error: unknown): string {
  if (isErrorWithCode(error)) {
    if (error.code === statusCodes.IN_PROGRESS) return 'Sign-in is already in progress.';
    if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
      return 'Google Play services is missing or out of date on this device.';
    }
    return `Google sign-in failed (${error.code}). ${error.message}`;
  }
  return error instanceof Error ? error.message : 'Google sign-in failed.';
}
