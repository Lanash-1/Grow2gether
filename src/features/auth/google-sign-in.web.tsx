import { useEffect, useRef, type ComponentRef } from 'react';
import { useColorScheme, View } from 'react-native';

import { getSupabase } from '@/lib/supabase';

const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
const GSI_SRC = 'https://accounts.google.com/gsi/client';

type GoogleIdApi = {
  initialize(options: {
    client_id: string;
    nonce: string;
    callback: (response: { credential: string }) => void;
  }): void;
  renderButton(
    parent: HTMLElement,
    options: {
      type: 'standard';
      theme: 'outline' | 'filled_black';
      size: 'large';
      shape: 'pill';
      text: 'continue_with';
      width: number;
    },
  ): void;
  disableAutoSelect(): void;
};

function googleId(): GoogleIdApi | undefined {
  return (window as unknown as { google?: { accounts?: { id?: GoogleIdApi } } }).google?.accounts
    ?.id;
}

let gsiLoading: Promise<void> | null = null;

function loadGsi(): Promise<void> {
  if (googleId()) return Promise.resolve();
  gsiLoading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = GSI_SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiLoading = null;
      reject(new Error('Could not load Google sign-in. Check your connection.'));
    };
    document.head.appendChild(script);
  });
  return gsiLoading;
}

/** A random nonce and its SHA-256 hash: Google gets the hash, Supabase the original. */
async function createNonce(): Promise<{ raw: string; hashed: string }> {
  const raw = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  const hashed = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  return { raw, hashed };
}

export type GoogleSignInProps = {
  /** Called with a message to show when sign-in fails. */
  onError: (message: string) => void;
};

/** Google's own sign-in button; exchanges the ID token for a Supabase session. */
export function GoogleSignIn({ onError }: GoogleSignInProps) {
  const holder = useRef<ComponentRef<typeof View>>(null);
  const dark = useColorScheme() === 'dark';

  useEffect(() => {
    let cancelled = false;

    async function setUp() {
      if (!webClientId) {
        onError('Google sign-in is not configured.');
        return;
      }
      await loadGsi();
      const nonce = await createNonce();
      const api = googleId();
      const parent = holder.current as unknown as HTMLElement | null;
      if (cancelled || !api || !parent) return;

      api.initialize({
        client_id: webClientId,
        nonce: nonce.hashed,
        callback: async ({ credential }) => {
          const { error } = await getSupabase().auth.signInWithIdToken({
            provider: 'google',
            token: credential,
            nonce: nonce.raw,
          });
          if (error) onError(error.message);
        },
      });
      api.renderButton(parent, {
        type: 'standard',
        theme: dark ? 'filled_black' : 'outline',
        size: 'large',
        shape: 'pill',
        text: 'continue_with',
        width: 280,
      });
    }

    setUp().catch((error: unknown) => {
      if (!cancelled) onError(error instanceof Error ? error.message : 'Google sign-in failed.');
    });
    return () => {
      cancelled = true;
    };
  }, [dark, onError]);

  return <View ref={holder} style={{ minHeight: 44, alignItems: 'center' }} />;
}

/** Stop Google from silently re-selecting the same account after sign-out. */
export async function signOutOfGoogle(): Promise<void> {
  googleId()?.disableAutoSelect();
}
