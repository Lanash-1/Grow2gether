# Grow2gether

A habit and goal tracker for pairs and small friend groups. Everyone in a circle sees each other's shared routines, nudges whoever is behind, and cheers whoever shows up.

The full product plan is in [docs/PRODUCT_PLAN.md](docs/PRODUCT_PLAN.md).

## Stack

- **App:** Expo (React Native) with Expo Router and TypeScript. One codebase for Android, web and, later, iOS.
- **Backend:** Supabase (Postgres, Auth, Realtime, Storage, Edge Functions).

## Run it

```sh
npm install
cp .env.example .env.local   # then fill in the Supabase URL and publishable key
npm run web                  # web app at http://localhost:8081
npm run android              # Android, on a connected device or emulator
```

Invite links and QR codes point at `EXPO_PUBLIC_WEB_URL`. Without it they use the app's own `grow2gether://` scheme, which opens the Android app but is not tappable in most chat apps.

The Android app needs a development build; it does not run in Expo Go. Building it locally needs JDK 17 and the Android SDK:

```sh
export ANDROID_HOME=$HOME/Library/Android/sdk
export JAVA_HOME=$(/usr/libexec/java_home -v 17)
npm run android
```

The first launch on Android 16 or later asks for the nearby-devices permission. The debug build needs it to reach the dev server on your computer.

In development, the character gallery is at `/dev/characters`.

## Sign-in

People sign in with Google. The app gets an ID token from Google and exchanges it for a Supabase session, so no client secret ships in the app.

- **Web:** Google's own button, using the Web OAuth client. Its authorized JavaScript origins must include the address the app is served from.
- **Android:** the native account picker. Google matches the app by package name and signing-key SHA-1, so each signing key (debug, release, Play app signing) needs its own Android OAuth client in the same Google Cloud project.
- **Supabase:** the Google provider lists the Web client ID first, then the Android client IDs.

Development builds also show **Continue as test user**, which signs in anonymously so several test people can exist without real accounts. It needs anonymous sign-ins enabled in the Supabase project; turn that off before release.

## Database

Schema changes are SQL files in `supabase/migrations`. With the Supabase CLI linked to the project:

```sh
supabase db push                                                    # apply new migrations
supabase gen types typescript --linked > src/lib/database.types.ts  # refresh the TypeScript types
```

## Checks

```sh
npm run typecheck
npm run lint
npm test            # unit tests for logic that needs no device
npm run test:db     # database rules, against the linked Supabase project
```

`test:db` signs in as anonymous test people and checks what each of them can and cannot do. It needs anonymous sign-ins enabled and the Supabase CLI linked. The test people are reused between runs, because Supabase allows only a few anonymous sign-ups per hour; their data is wiped before and after each run.

## Layout

```
src/app/          routes (Expo Router)
src/characters/   animated characters and moods
src/components/   shared UI
src/features/     auth, profile, circles, habits, feed and other feature logic
src/theme/        design tokens
src/lib/          Supabase client, query setup, date helpers
supabase/         migrations, edge functions, database tests
docs/             product plan
```
