# Grow2gether — Product Plan

Status: planning complete, development not started · Last updated: 2026-12-30

Grow2gether is a habit and goal tracker for pairs and small friend groups. Everyone in a circle can see each other's shared routines, nudge whoever is behind, and cheer whoever shows up.

---

## 1. Decisions made

| Area | Decision |
|---|---|
| Purpose | Built for my own circle first; a public launch is a later decision |
| Audience | Pairs and small groups, modelled as one concept: a **circle** |
| Tracking | Recurring habits, long-term goals, shared circle goals. No one-off tasks |
| Motivation | One-tap nudges, reactions, comments, circle chat, activity feed |
| Visibility | Chosen per habit and per goal: private, or shared with selected circles |
| Check-in | One tap, with an optional note or photo |
| Accountability | Streaks, weekly recap, leaderboard (completion rate), XP and levels |
| Stakes and dares | **Dropped** |
| Automatic notifications | Own reminders, end-of-day pending, social triggers, streak at risk |
| Look and feel | Bold and gamified; each person has a named, animated character |
| Characters | Preset cast with moods; original artwork drawn and animated in code |
| Platforms | Android and web first, iOS later |
| Client stack | React Native with Expo, one TypeScript codebase for Android, web and iOS |
| Backend | Supabase (Postgres, Auth, Realtime, Storage, Edge Functions) |
| Sign-in | Google only |
| Joining a circle | Invite link, invite code, QR code |
| Release | Everything in one release, distributed through Play Store closed testing |

---

## 2. Core concepts

**Person.** A display name, a chosen character with its own name and color, a timezone, and a level earned through XP.

**Circle.** A private group of 2 to 12 people. A person can be in several circles (partner, gym friends, family) and share different things with each.

**Habit.** A recurring routine owned by one person.
- Kind: *check* (done or not) or *count* (a number against a target, such as 8 glasses or 20 minutes).
- Schedule: every day, specific weekdays, or N times per week.
- Optional reminder times.
- Shared with zero or more circles.

**Goal.** A long-term target owned by one person, with an optional deadline.
- Kind: *numeric* (start value, target value, optional unit) or *milestones* (an ordered checklist of 1 to 20). The kind is chosen when the goal is created and does not change.
- A numeric target can be below the start, for a number to bring down, such as a weight or a debt.
- Progress updates can carry a note or photo. A numeric update records where the person stands now, not how much they added.
- Shared with zero or more circles.
- Up to 50 active goals per person.

**Challenge (shared circle goal).** A habit template created inside a circle, such as "10k steps every day in January". Members join it; each gets a linked habit with the same definition, shared with that circle automatically. The circle sees a side-by-side grid of members by day.

**Check-in.** One per habit per day, with an optional note and photo. It can be made for today or backfilled for yesterday only; backfilled check-ins are labelled as added late. It can be undone on the same day.

**Feed event.** Something that happened in a circle: a check-in, a streak milestone, a streak ending, goal progress, a goal achieved, a challenge created or joined, a member joining, a level-up, a weekly recap. Events take reactions and comments.

**Nudge.** A push sent from one member to another about a specific habit that is still pending today.

---

## 3. Features

### 3.1 Onboarding
1. Welcome screens, then Google sign-in.
2. Pick a character, pick its color, name it, confirm display name.
3. Grant notification permission, with an explanation of why it matters here.
4. Create a circle or join one (link, code, or QR).
5. Add a first habit and choose which circles see it.

### 3.2 Today
- My habits due today, each with a one-tap check-in. Tapping the rest of the row opens the check-in sheet for an amount, a note and a photo.
- Yesterday's unchecked habits, tucked behind a "Catch up" row.
- My character, showing a mood driven by my day.
- A progress ring for today.
- For each circle: every member's character with their shared habits marked done or pending. Tapping a pending habit sends a nudge.

### 3.3 Habits
- Create, edit, archive.
- Detail view: calendar heatmap, current and best streak, completion rate, history with notes and photos.
- Sharing can be changed at any time. Unsharing a habit from a circle removes it from that circle's board and hides its past events there.

### 3.4 Goals
- Create a numeric or milestone goal, with an optional deadline.
- Post progress updates; tick off milestones. An update can be removed, and a milestone unticked; the goal goes back to where it stood.
- A goal is achieved by itself when the number reaches the target or the last milestone is ticked. It becomes active again if that stops being true, and the achievement post is taken back.
- Shared circles see each update and the achievement in their feed, with the progress bar, note and photo. Achieving a goal also notifies circle mates as a friend milestone.
- States: active, achieved, abandoned ("dropped" in the app). A dropped goal takes no updates until it is picked up again.
- A goal's own page is for its owner. Circle mates follow it in the feed, and see it with its progress on the owner's profile.

### 3.5 Challenges
- Any member creates one in a circle and takes part from the start; others join with one tap. A circle runs at most ten at a time.
- Joining gives the person a habit of their own with the challenge's definition, shared with that circle. It shows on Today and takes check-ins, notes, photos, nudges and streaks like any habit.
- The definition (what is tracked, target, schedule) is fixed once the challenge exists. Each participant sets their own reminder times and may share the habit with other circles too.
- The person who started it, or the circle owner, can change its name, emoji, color and last day, end it early, or delete it. Changes to the name and look carry over to everyone's habit.
- Leaving archives the person's habit with its history; archiving the habit leaves the challenge. A restored habit is an ordinary habit of their own. Leaving the circle leaves its challenges.
- When a challenge ends or is deleted, everyone keeps their habit and is free to change it.
- Board: each participant's last seven days, days (or weeks) done, completion rate, how many have finished today, and a group streak (days in a row on which every participant completed; weeks for a challenge counted per week).
- First day defaults to today and can be up to a year ahead; the last day is optional. Someone who joins late is measured from the day they joined.
- The circle's feed shows a post when a challenge starts and when someone joins.

### 3.6 Nudges
- Preset messages plus optional custom text, up to 140 characters.
- A habit can be nudged from the circle board while it is still open today for its owner.
- Limits: one nudge per sender per habit per day; at most three nudges received per habit per day.
- The inbox entry offers **Mark done** and an **On it** quick reply, which tells the sender.
- The nudger earns XP if the check-in follows within 3 hours.

### 3.7 Feed, reactions, comments, chat
- One feed per circle, updating live.
- Emoji reactions (👏 🔥 💪 ❤️ 😂 🎉) and text comments on any event. Holding a reaction shows who gave it. A comment can be removed by its author or by the circle's owner.
- A check-in is posted when it completes the habit, with its note and photo. Undoing it takes the post away.
- One text-only chat thread per circle, opened from the circle's header. Messages are up to 1000 characters; new ones arrive live.
- A message can be removed by its sender or by the circle owner. Messages stay when their sender leaves the circle.
- Unread messages are counted per circle and shown on the circle list and on the chat button. Someone who joins can read the history; their unread count starts from the day they joined.
- Chat notifications are batched: while a person has an unread chat notice from a circle, later messages update that notice with the count and the latest message instead of pushing again. Someone who has the chat open (read in the last two minutes) is not notified at all. Opening the chat clears the notice. Chat can be switched off as a type, or silenced by muting the circle.
- Streak endings are posted gently ("Ravi's 12-day streak ended — send a cheer") so the circle can respond. Only streaks of three or more are posted, and only once they can no longer be saved by adding yesterday late.

### 3.8 Streaks
- Daily and weekday habits: consecutive scheduled days completed. Unscheduled days never break a streak.
- N-per-week habits: consecutive weeks in which the target was met.
- Milestones at 7, 30, 100 and 365 create a feed event and award XP.
- A streak stays alive while no scheduled day has gone by unfinished, so today (or, for N-per-week habits, the current week) can still be completed.

### 3.9 Leaderboard
- Weekly, per circle, Monday to Sunday in the circle's timezone. It is the circle's Ranks view, showing this week as it stands and last week as it ended.
- Score is the **completion rate** of the habits a member shares with that circle: completed scheduled occurrences divided by scheduled occurrences. For N-per-week habits, `min(done, N) / N`.
- Days are each member's own. While the week is running, a day counts as scheduled once it has gone by, or as soon as it is done, so an open today never lowers a score. An N-per-week habit only counts the check-ins that can no longer be made up in the days left.
- A member needs at least 3 scheduled occurrences in the week to be ranked.
- Tiebreakers: total check-ins, then who got there first.
- A habit counts from the day it began or was shared with the circle, whichever is later, until the day it was archived.
- Past weeks are frozen when the recap is generated. Leaving a circle takes a person out of its recaps.

### 3.10 XP and levels
Characters do not change, so XP drives a personal level shown beside the character.

| Action | XP |
|---|---|
| Check-in | 10 |
| All of today's habits done | 15 bonus |
| Streak milestone at 7 / 30 / 100 / 365 | 50 / 200 / 500 / 1000 |
| Goal milestone completed | 30 |
| Goal achieved | 200 |
| Reaction or comment on a friend's event (cap 10 per day) | 2 |
| Nudge followed by a check-in within 3 hours (cap 5 per day) | 5 |

Level titles follow the growth theme: Seed, Sprout, Sapling, Tree, Grove, Forest, reached at 0, 100, 400, 1200, 3000 and 7000 XP.

- XP is a ledger: each thing earns once, and the Me tab lists what was earned, day by day.
- XP follows what earned it. Undoing a check-in, unticking a milestone or deleting a goal takes its XP back; streak milestones, cheers and nudge assists stay.
- "All of today's habits" means every daily and weekday habit scheduled that day. N-per-week habits have no set days, so they neither earn the bonus nor block it. Only today and yesterday can still gain or lose it.
- Reaching a level is posted to the person's circles, once per level.

### 3.11 Weekly recap
Generated every Monday at 08:00 in the circle's timezone and posted to the feed with a push. A circle's first recap is for the first full week after it was created; a week in which nobody had anything scheduled is recorded without a post.
- Each member's completion rate and rank.
- Longest active streak, of at least three days or two weeks.
- Most improved against the previous week.
- Most supportive (reactions, comments and nudges given).
- Who could use a push this week: up to three ranked members who did less than half of what they planned.

The post is the circle's own, so it has no author; members can react to it and comment on it. Each member's notification carries their own result and opens last week's board.

### 3.12 Characters
- A cast of eight original creatures built from simple vector shapes: Sprout, Pebble, Ember, Drop, Puff, Spike, Cap, Nova. Each is a body and one accessory that sways; the face, the moods and all motion are shared, so every character can feel everything.
- Six color variants each. Each character has a color of its own that it comes in until the person picks another.
- A person chooses their character, its color and its name at onboarding and can change all three, and their own name, from the Me tab. A change shows for their circles straight away.
- Six moods, derived from the person's state:

| Mood | Shown when |
|---|---|
| Idle | Default |
| Celebrating | Everything planned today is done, and for a moment after each check-in |
| Fired up | A streak of 7 or more is alive |
| Worried | Habits still pending late in the day |
| Down | Missed a scheduled habit yesterday |
| Cheering | For a moment after the person nudges someone |

- Characters appear on Today, circle boards, the feed, the leaderboard podium and profiles.
- Characters hold still for people who have asked their device for less motion.

### 3.12a Celebrations
What a person earns is celebrated wherever in the app they are, driven by the XP ledger rather than by the screen they happen to be on:

| Earned | Shown |
|---|---|
| Any XP | A toast with the amount and what it was for |
| Everything planned for the day done | Confetti |
| A streak milestone, an achieved goal, a new level | A dialog with the person's buddy celebrating under confetti |

Only what arrives while the app is open is celebrated; nothing is replayed at the next launch. XP lost and earned again does not celebrate the same level twice in a session. Confetti is skipped for people who have asked for less motion.

### 3.13 Circles and invites
- Invite link `https://<domain>/join/<code>`, an 8-character code, and a QR code encoding the same link.
- The link opens the Android app if installed; otherwise it opens the web app, which shows the code and where to get the app.
- Roles: the owner can rename the circle, remove members, reset the invite code, transfer ownership and delete the circle. Members can leave.
- When someone leaves, their shared items and feed events are removed from that circle.

### 3.14 Inbox and settings
- Inbox: nudges, reactions, comments, recaps, joins.
- Settings: per-type notification toggles, per-circle mute, quiet hours, end-of-day time, theme, sign out, delete account.

---

## 4. Notifications

All notifications are scheduled and sent by the server, so a habit completed on one device never triggers a reminder on another.

| Notification | Trigger | Default |
|---|---|---|
| Habit reminder | The reminder time set on the habit, if it is still pending | On |
| End-of-day pending | 20:00 local (the person can move it), if anything is pending. One message listing the habits | On |
| Streak at risk | 22:00 local, for pending habits with a streak of 3 or more. One message | On |
| Nudge | A member nudges you | On |
| New challenge | Someone starts a challenge in your circle | On |
| Last one pending | Everyone else in a challenge has finished today and you are the only one left. At most once a day per challenge; not sent for challenges counted per week | On |
| Friend milestone | A circle member hits a streak milestone or achieves a goal. Once per person, even when the habit is shared with two circles they are both in | On |
| Reaction or comment | Someone responds to your event. A reaction notifies once per person per post, however often it is changed | On |
| Chat | A new message in a circle, unless you have its chat open. One notice per circle until it is read; later messages update it without another push | On, mutable per circle |
| Weekly recap | Monday 08:00, circle timezone | On |
| Member joined | Someone joins your circle | On |

Rules:
- Quiet hours default to 22:30–07:00 local. Reminders the person scheduled themselves still fire.
- Pushes about other people's activity (reactions, comments, milestones, joins, new challenges) are capped at five per day; the rest land in the inbox only. Nudges are not counted.
- Every type can be switched off individually, and a circle can be muted. What is switched off or muted still reaches the inbox, except alerts about a person's own habits, which are not written at all.
- A push that could not be sent within ten minutes is dropped rather than delivered late.
- An N-per-week habit is open every day until its week is met, so its reminders keep coming. It counts as pending for the end-of-day and streak-at-risk alerts only once every day left in the week is needed to reach the target.
- Opening a notification about a person's own habits leads to Today; one about a post leads to that circle's feed.

Channels:
- **Android:** Firebase Cloud Messaging, sent directly by our dispatcher. Expo's push service is not used, because it needs an Expo account and the app is built locally.
- **Web:** the standard Web Push API with a service worker, sent directly by our dispatcher, which encrypts each message for the browser and signs the request with the project's own key pair (VAPID). Expo's notification library does not cover web, so this path is built separately. The dispatcher sends only to the push services browsers use (Google, Mozilla, Apple, Microsoft), since the address to send to comes from the browser. Clicking a notification brings the open app to the right screen, or opens the inbox if the app is closed.
- **iOS (later):** Apple Push Notification service, through Firebase Cloud Messaging.

Web push limits to expect: it needs permission per browser, it does not work in private windows, and on iPhone it works only after the web app is added to the Home Screen. The web app has a manifest and icons so that it can be added there.

---

## 5. Screens

Mobile uses five bottom tabs. Web uses the same routes, with a left sidebar above 900px. From 1240px, screens with supporting content show it in a second column: Today puts the circles beside the person's habits, and a circle keeps its feed in view beside the selected view (so Feed is not a tab there).

| Tab | Screens |
|---|---|
| Today | Today board, check-in sheet, habit list, habit detail, habit create and edit |
| Circles | Circle list; circle detail with Board, Feed, Ranks (the leaderboard), Challenges, Members and a chat button; invite sheet; QR scanner; challenge detail; member profile |
| Goals | Goal list, goal detail, create and edit, progress update sheet |
| Inbox | Notification list |
| Me | Profile, buddy editor (character, color and names), XP history, notification settings, a link to the habit list |

Other: onboarding flow, join-by-link landing page, privacy policy, account deletion page.

The join page is where an invite link lands. Signed out, it shows the invite code and a sign-in button, and remembers the invite through sign-in and onboarding. In a browser it also says how to use the code in the Android app; on an Android phone it offers to open the invite in the app, and links to the app's store page once that address is configured. A link whose code cannot be a real one says so without asking the person to sign in.

A member's profile is opened from the Ranks or Members view. It shows their buddy and level, the circles the two people share, and the habits and goals they share with those circles, and nothing else.

---

## 6. Architecture

```
Expo app (Android, web, later iOS)
        |
        |  supabase-js: queries, realtime, storage
        v
Supabase
  ├─ Postgres + row-level security   data and all business rules
  ├─ Auth                            Google sign-in
  ├─ Realtime                        feed, chat, circle boards
  ├─ Storage                         check-in and goal photos (private bucket)
  ├─ pg_cron                         reminders, alerts, streak reconciliation, recaps
  └─ Edge Functions                  push dispatcher, weekly recap, account deletion
        |
        v
FCM (Android)        Web Push (browsers)
```

### Client
- Expo SDK 58, TypeScript in strict mode, Expo Router for navigation and deep links.
- TanStack Query for server state, with realtime events invalidating queries. Check-ins are optimistic and queued when offline (see Offline below).
- Zustand for local UI state; react-hook-form and zod for forms.
- Styling with our own design tokens and StyleSheet. No UI kit, because the look is custom.
- Characters with react-native-svg and Reanimated, which run on Android and web.
- Google sign-in through the native Google library on Android and Google Identity Services on web, both exchanging an ID token with Supabase.
- Photos are resized to 1280px and compressed before upload.
- Development builds are required from the start; Expo Go cannot run native Google sign-in or push.

### Server
- Streaks, completion rates, XP and leaderboard scores are computed in Postgres, so every client sees the same numbers.
- Notifications use an outbox: database functions insert rows into `notifications` and decide there whether each is pushed. The database calls the dispatcher Edge Function as soon as a push is queued, and again every minute while any wait; the dispatcher sends them and records the result.
- Scheduled jobs:

| Job | Frequency | Does |
|---|---|---|
| `send-due-alerts` | Every minute | Reminders, end-of-day and streak-at-risk alerts whose moment has passed since the last run, by each person's local time. After an outage it reaches back at most 15 minutes |
| `retry-pending-pushes` | Every minute | Calls the dispatcher again while any push waits |
| `post-ended-streaks` | Hourly | Posts streaks that can no longer be saved to the feed |
| `trim-job-history` | Daily | Deletes the scheduler's run history older than three days |
| `generate-recaps` | Every 15 minutes | Freezes and posts last week for circles whose Monday 08:00 has come. A circle that was missed is caught up later in the week |

### Data model

| Table | Purpose |
|---|---|
| `profiles` | Display name, character, character name and color, timezone, XP. Readable by circle mates, so nothing private lives here |
| `circles` | Name, emoji, color, timezone, invite code, owner |
| `circle_members` | Membership. The owner is recorded on the circle |
| `habits` | Definition, schedule, reminder times, optional `challenge_id` |
| `habit_shares` | Which circles see a habit |
| `habit_stats` | Latest streak and the day it reached, best streak, total completions. Rebuilt from check-ins by triggers; whether the streak is still alive is worked out from today's date when it is read |
| `checkins` | One row per habit per local date: value, note, photo path |
| `goals`, `goal_milestones`, `goal_updates`, `goal_shares` | Long-term goals, their milestones, the trail of progress updates, and which circles see them. Where a goal stands is recomputed from its updates |
| `challenges` | Shared habit template belonging to a circle: definition, first and last day, who started it, when it was ended. Participants are the habits that point at it |
| `feed_events` | Per-circle timeline entries, written by database triggers and by an hourly job that looks for ended streaks |
| `reactions`, `comments` | Responses to feed events |
| `messages` | Circle chat |
| `chat_reads` | How far each person has read each circle's chat |
| `nudges` | Who nudged whom, about which habit, on which date |
| `notifications` | Inbox and push outbox |
| `user_settings`, `circle_mutes` | Notification preferences and muted circles, readable only by their owner |
| `push_tokens` | Device and browser tokens per person |
| `xp_events` | XP ledger |
| `weekly_recaps` | Frozen weekly results per circle |

### Offline
- The device keeps what every tab needs to open: the person's profile, habits with recent check-ins, goals, circles, inbox and settings. Feeds, chat, leaderboards and challenges are only shown fresh. The copy is kept apart for each person, for at most a week, and is removed on sign-out, on account deletion and when someone else signs in. A new version of the app starts with an empty copy, and a check-in still waiting to be sent at that moment is lost.
- A check-in or an undo made without a connection is shown at once, kept on the device and sent when the connection is back, in the order made, also if the app was closed in between. Sending is tried again for as long as the request does not get through; an answer from the server, even a refusal, is final, and a refused check-in is taken back on screen.
- Everything else needs a connection, and fails at once with a message that says so rather than waiting.
- A check-in with a new photo is not queued, because the photo cannot be uploaded. The sheet says so, and offers to check in without it.
- A notice at the top of every screen says when the device is offline and how many check-in changes are waiting.
- A session that runs out while offline cannot be renewed until the connection is back. The person stays signed in on what the device has saved, and nothing is sent in their name until the session is renewed, which can take up to a minute after reconnecting.
- When refreshing fails, a screen keeps showing what it has. The error card appears only when there is nothing to show.
- Signing out while check-ins are still waiting to be sent asks first, because they would be lost.
- Signing out ends the session on this device only, and works without a connection. The server is then told as soon as it can be reached; if the device's push registration could not be removed, the device gives up its push address instead.

### Accessibility
- Every control has a role and a name for screen readers; tabs, choices and switches report their state; progress rings and bars report their value.
- Errors are announced when they appear. Dialogs and sheets keep screen readers inside them while open.
- Text colors meet WCAG AA contrast (4.5:1) in both themes, including the red, green and gold used for problems, done states and celebrations.
- Touch targets are at least 44 points. Text follows the device's text size; layouts wrap rather than clip, checked at 1.5 times.
- Characters and confetti stand still when the device asks for reduced motion.
- On the web each screen names the browser tab.

### Privacy and security
- Row-level security on every table. A habit, goal, check-in or photo is readable only by its owner and by members of circles it is shared with.
- Photos live in a private bucket and are served through short-lived signed URLs.
- Joining a circle goes through a server function that checks the code and the 12-member cap.
- Nudge limits are enforced in the database, not only in the app.
- Account deletion is available in the app (Me > Delete account) and on a public web page (`/delete-account`, after signing in there), as Google Play requires. The person confirms once; an Edge Function then removes their photos and their account, and the database removes everything else that was theirs: profile, habits, check-ins, goals, messages, comments, reactions, XP, notifications and devices. A circle they own passes to its longest-standing member, or is deleted with its last member. If the photos cannot be removed, the account is kept and the person is asked to try again.
- A privacy policy page (`/privacy`) is published with the web app and linked from the sign-in page and from Me. It is open without signing in.

### Time
- Each person's timezone is read from their device and stored on their profile. The app updates it when the device's timezone changes.
- A check-in is recorded against the person's local date. Days end at local midnight.
- Weeks run Monday to Sunday.

---

## 7. Repository layout

```
src/
  app/               Expo Router routes
  features/          today, habits, goals, circles, feed, chat, nudges, profile
  characters/        vector characters and mood animations
  components/        shared UI
  theme/             design tokens
  lib/               supabase client, query setup, notifications, utilities
supabase/
  migrations/        schema, policies, functions, cron jobs
  functions/         edge functions
  tests/             database and policy tests
docs/                this plan and later decisions
.github/workflows/   CI
```

---

## 8. Build order

Everything ships in one release. The work is still ordered so the app is usable on internal builds from stage 4 onward, which lets problems surface before the end.

| # | Stage | Size |
|---|---|---|
| 0 | Foundations: Expo scaffold, Supabase project, CI, design tokens, navigation shell | M |
| 1 | Google sign-in, profiles, character picker, first character and moods | M |
| 2 | Circles: create, invite link, code, QR, join, roles | M |
| 3 | Habits and check-ins with note and photo; Today screen | L |
| 4 | Streaks, habit detail, sharing rules, circle board | M |
| 5 | Feed, reactions, comments | M |
| 6 | Notification pipeline: tokens, outbox, dispatcher, inbox, preferences, quiet hours; nudges | L |
| 7 | Automatic notifications: reminders, end-of-day, streak at risk, social triggers | M |
| 8 | Goals: numeric and milestones | M |
| 9 | Challenges | M |
| 10 | Circle chat | S |
| 11 | XP, levels, leaderboard, weekly recap, friend profile | L |
| 12 | Remaining characters; animation and celebration polish | M |
| 13 | Web: responsive layouts, web push, join landing page | M |
| 14 | Offline queue, accessibility pass, account deletion, privacy policy | M |
| 15 | Release: Play Console listing, closed testing track, web deployment | S |

### Testing
- Database tests for every policy and for the streak, scoring and XP functions.
- Unit and component tests for client logic.
- End-to-end flows on Android (sign in, join circle, check in, nudge) and a smoke test on web.
- CI runs lint, type check and tests on every push.

### Release criteria
- Every feature in section 3 works on Android and web.
- A second account in the same circle sees updates within a few seconds.
- Pushes arrive on Android with the app closed.
- No table is readable across circles that do not share the item.
- Account deletion removes the person's data and photos.

---

## 9. Accounts and costs

Accounts to create before stage 0:

| Account | Used for | Cost |
|---|---|---|
| Supabase | Backend | Free plan |
| Expo (EAS) | Not needed: Android is built locally | — |
| Google Cloud | OAuth clients for Google sign-in | Free |
| Firebase | Cloud Messaging for Android push | Free |
| Google Play Console | Closed testing | 25 USD once |
| Domain (optional) | Nicer invite links | About 10 USD a year |

Supabase free plan limits that matter here:
- 500 MB database and 1 GB file storage. At roughly 200 KB a photo, that is about 5,000 photos.
- A free project is paused after a week of low activity. Daily use by the circle keeps it awake.

Google Play:
- A personal developer account created after 13 November 2023 must run a closed test with at least 12 testers opted in for 14 continuous days before it can apply for production access.
- This does not block using the app with the circle. It only matters for a public listing, and the closed test can serve as that qualifying run if the circle reaches 12 testers.
- The internal testing track is the quickest way to get day-to-day builds onto the circle's phones while the closed track is being set up.

---

## 10. Later

Not in this release:
- iOS app. This adds Sign in with Apple, APNs and the Apple Developer Program at 99 USD a year.
- Skip days and streak freezes for sickness or travel.
- Linking habits to the goal they feed.
- Photo retention controls and data export.
- Languages other than English.
- Home screen widgets.
- Health data imports, such as steps.
- Public launch, monetization, moderation tools.

---

## 11. Risks

| Risk | Mitigation |
|---|---|
| One large release delays feedback from the circle | Internal builds from stage 4; the build order front-loads the daily loop |
| Some Android phones delay or drop pushes for battery saving | High-priority messages; an onboarding step for battery settings on affected brands |
| Notification fatigue makes people mute the app | Daily caps, quiet hours, per-type toggles, batching |
| Leaderboard pushes people toward trivially easy habits | Completion-rate scoring with a 3-occurrence minimum; revisit after a month of use |
| Code-drawn characters look plain | Build one character fully in stage 1 and judge it before drawing the other seven |
| Free plan storage fills with photos | Compression on upload; retention controls planned |
| Web push is weaker than mobile push | Treat Android as the primary reminder channel; web push is best effort |

---

## 12. Defaults chosen without asking

These were filled in to complete the plan and are easy to change now:
- Circle size capped at 12.
- A person can be in at most 20 circles.
- Backfill limited to yesterday.
- A check-in can be undone only on the day it was made.
- At most 50 active habits per person, and at most 5 reminder times per habit.
- Weekday habits take check-ins only on their days. Weekly habits take them any day.
- Check-in photos are shrunk to 1280 pixels on the long side before upload.
- Streak endings are posted to the feed, for streaks of three or more.
- Comments are limited to 500 characters.
- Nudges are limited to 140 characters and are not counted in the daily cap on social pushes.
- Android pushes are sent straight to Firebase Cloud Messaging rather than through Expo's push service.
- The streak-at-risk alert is fixed at 22:00; only the end-of-day time can be moved.
- A comment notifies the person whose post it is on, not others who commented.
- Reminders, the end-of-day summary and the streak-at-risk alert are not written to the inbox at all when switched off; everything else still lands there.
- Chat is text only.
- All reminders are sent by the server rather than scheduled on the device.
- Offline, only check-ins and undos are queued; other changes ask for a connection.
- The device keeps a person's data for at most a week without a refresh.
- The privacy policy says the app is not meant for children under 13.
- English only.
- One production Supabase project plus local development; no staging project.
- The web app is hosted on GitHub Pages, under the repository's name, and published on every push to `main`.
