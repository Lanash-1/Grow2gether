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

The Android app needs a development build; it does not run in Expo Go.

## Checks

```sh
npm run typecheck
npm run lint
```

## Layout

```
src/app/          routes (Expo Router)
src/components/   shared UI
src/theme/        design tokens
src/lib/          Supabase client, query setup
supabase/         migrations, edge functions, database tests
docs/             product plan
```
