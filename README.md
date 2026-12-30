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

## Notifications

Every notification is a row in `notifications`: it is the inbox entry and the push waiting to be sent. The database decides whether to push (type switched off, circle muted, quiet hours, daily cap, no device) and calls the `push-dispatch` Edge Function, which delivers to Android through Firebase Cloud Messaging and to browsers through Web Push.

One-time setup per Supabase project:

```sh
supabase functions deploy push-dispatch

# Where the dispatcher is, and the publishable key to call it with
supabase db query --linked "insert into private.app_config (key, value) values
  ('dispatch_url', 'https://<project ref>.supabase.co/functions/v1/push-dispatch'),
  ('publishable_key', '<publishable key>')
  on conflict (key) do update set value = excluded.value"

# The Firebase service account the dispatcher sends with (Firebase console > Project settings > Service accounts)
supabase secrets set FCM_SERVICE_ACCOUNT="$(cat path/to/service-account.json)"
```

For the Android app to receive pushes, add the Android app (`com.lanapps.grow2gether`) to the Firebase project, put its `google-services.json` in the project root and rebuild. The file is git-ignored. Without it the app builds and runs, and notifications show in the inbox only.

### Web push

Browsers get pushes through the standard Web Push API: a small service worker (`public/sw.js`) shows them, and the dispatcher encrypts each message for the browser and signs the request with the project's VAPID key pair. No Firebase is involved. One command makes the pair and stores both halves:

```sh
node scripts/setup-web-push.mjs --subject mailto:you@example.com
```

It writes the public key to `.env.local` as `EXPO_PUBLIC_VAPID_PUBLIC_KEY` and stores the private key as a secret of the Edge Function, without printing it. The subject is a contact the push services (Google, Mozilla, Apple, Microsoft) can use if something goes wrong. Restart the dev server afterwards, and set the same public key wherever the web app is built for release.

Without the key the web app runs with no push, and says so under Me > Notifications. Browsers allow push only on https or `localhost`, not in private windows, and on an iPhone only once the app is added to the Home Screen (which the web manifest in `public/` makes possible).

Until credentials are set for a kind of device, pushes to it are recorded as skipped with the note `push_not_configured`.

## Account deletion and privacy

A person deletes their account under Me > Delete account, or on the web at `/delete-account` after signing in there (the public address Google Play asks for). The `delete-account` Edge Function removes their photos from storage and then the account, and the database removes everything else that was theirs. Deploy it once per project:

```sh
supabase functions deploy delete-account
```

The privacy policy is the page `/privacy`, open without signing in. Its text is in `src/features/legal/privacy.ts`; keep it true to what the app does. Set `EXPO_PUBLIC_CONTACT_EMAIL` to give it a contact address.

## Offline

The app keeps each person's own habits, goals, circles and inbox on the device (for up to a week, apart for each person, removed on sign-out), so it opens without a connection. Check-ins and undos made offline are kept, shown as done, and sent in order once the connection is back, also after the app was closed in between. Everything else needs a connection and says so. A check-in with a new photo is not queued, because the photo cannot be uploaded.

To try it on the Android emulator: `adb shell cmd connectivity airplane-mode enable`, then `disable`. A debug build loads its code from the dev server over the emulated network, which airplane mode cuts, so it cannot be restarted while offline unless it reaches the dev server over USB instead (`adb reverse tcp:8081 tcp:8081`, with the app's dev server host set to `localhost:8081`). A release build carries its code and has no such need.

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
src/features/     auth, profile, circles, habits, goals, challenges, feed, chat, leaderboard, xp, celebrations, nudges, notifications, offline, account, legal and other feature logic
src/theme/        design tokens
src/lib/          Supabase client, query setup, date helpers
supabase/         migrations, edge functions (push-dispatch, delete-account), database tests
public/           files the web app serves as they are: service worker, manifest, icons
scripts/          one-time setup helpers
assets/           images bundled into the apps; brand/icon.svg is the source of the icons
docs/             product plan
```
