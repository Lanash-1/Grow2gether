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

## Release

Values for a release go in `.env.production.local` (git-ignored, same keys as `.env.example`). Release builds read it before `.env.local`, so what is set there wins. At least `EXPO_PUBLIC_WEB_URL` differs: the address the web app is served from.

Before the first release:

- Turn off anonymous sign-ins in the Supabase project (Authentication > Sign In / Providers) and remove the test people and their data. `npm run test:db` needs anonymous sign-ins, so run it against a project that still has them.
- Set the push credentials (see Notifications) and a contact address for the privacy page (`EXPO_PUBLIC_CONTACT_EMAIL`).

### Android

```sh
# Once: the upload key. Keep the file and its password safe.
keytool -genkeypair -v -storetype PKCS12 -keyalg RSA -keysize 2048 \
  -validity 10000 -alias upload -keystore ~/grow2gether-upload.jks

# Each release: raise "version" and "android.versionCode" in app.json, then
scripts/build-android-bundle.sh ~/grow2gether-upload.jks
```

The script asks for the keystore password and writes `android/app/build/outputs/bundle/release/app-release.aab`, the file to upload in the Play Console. Google signs what testers install with its own app-signing key, so Google sign-in needs an Android OAuth client for that key's SHA-1 (Play Console > Test and release > App integrity) as well as one for the upload key, each added to the Supabase Google provider's client IDs.

To try a release build on a device without Play: `npx expo run:android --variant release`. It is signed with the debug key.

The listing text, the answers for the data safety form and the store graphics are in [docs/STORE_LISTING.md](docs/STORE_LISTING.md) and `store/`.

### Web

```sh
npx expo export --platform web   # writes dist/
```

Serve `dist/` from any static host over https, with every path that is not a file answered by `index.html` (the app does its own routing), and `sw.js` not cached for long. Then add the address to the Web OAuth client's authorized JavaScript origins and set it as `EXPO_PUBLIC_WEB_URL` for the next builds of both apps, so invite links point at it. The privacy policy is then at `/privacy` and account deletion at `/delete-account`: the two addresses the Play Console asks for.

The icons are drawn from `assets/brand/icon.svg`; `python3 scripts/render-icons.py` renders them again after a change.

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
scripts/          setup and release helpers
assets/           images bundled into the apps; brand/ holds the drawings the icons are rendered from
docs/             product plan, store listing
store/            graphics for the Play Store listing
```
