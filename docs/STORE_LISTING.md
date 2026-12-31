# Play Store listing

Text and answers for the Play Console, written to match what the app does. Change them here first when the app changes.

## Listing

| Field | Value |
|---|---|
| App name | Grow2gether |
| Short description (80) | Build habits with friends who nudge you, cheer you on and won't let you skip. |
| Category | Productivity |
| Tags | Habit tracker, Productivity, Self-improvement |
| Contact email | the address in `EXPO_PUBLIC_CONTACT_EMAIL` |
| Website | https://lanash-1.github.io/Grow2gether |
| Privacy policy | https://lanash-1.github.io/Grow2gether/privacy |

### Full description

Habits stick when someone is watching. Grow2gether puts you and a few people you trust in a circle, where everyone sees the routines the others chose to share, nudges whoever is falling behind, and cheers whoever shows up.

**Track what matters**
- Daily, weekday and weekly habits, checked off with one tap
- Count habits such as glasses of water or pages read
- Long-term goals with numbers or milestones
- An optional note or photo with any check-in

**Do it together**
- Circles of 2 to 12 people, joined by link, code or QR code
- Choose for each habit and goal which circles see it
- One-tap nudges when a friend is behind, and reactions and comments when they deliver
- A circle feed, a chat, shared challenges and a weekly leaderboard and recap

**Stay motivated**
- Streaks, XP and levels
- A buddy character of your own that celebrates when you show up and worries when you do not
- Reminders at the times you pick, an end-of-day summary and a warning before a streak breaks

**Yours to control**
- Private until you share it; nothing is public
- No ads and no tracking
- Works offline: check in without a connection and it is sent when you are back
- Delete your account and everything in it at any time

## Graphics

In `store/`: `feature-graphic.png` (1024 x 500) and phone screenshots (1242 x 2208, the 9:16 Play asks for). The app icon is `public/icons/icon-512.png`.

AI asset declaration: the app icon and the feature graphic are labelled as created using AI (they were drawn in code by an AI assistant). The screenshots are captures of the app and are not labelled.

## App content declarations

| Question | Answer |
|---|---|
| Ads | No ads |
| App access | All functionality needs a Google sign-in; no special access to provide beyond a tester's own Google account |
| Content rating | Category: all other app types. No ratings-relevant content in the app itself. People can exchange text and photos; shared content is the main content of the app; nothing is shared publicly; there is no blocking, reporting or chat moderation; interactions are limited to invited friends. No online content from the developer, no age-restricted products, location sharing, purchases, rewards, browser, news or education. Result: 12+ / Teen |
| Target audience | 13 and over |
| News app, health app, financial features, government app | No |
| Account deletion address | https://lanash-1.github.io/Grow2gether/delete-account |

## Data safety

Data is encrypted in transit. People can ask for their data to be deleted: in the app under Me > Delete account, or at the address above. Nothing is shared with third parties, and nothing is used for advertising or analytics.

| Data type | Collected | Why | Required |
|---|---|---|---|
| Name | Yes | App functionality, account management | Yes |
| Email address | Yes | Account management (sign-in) | Yes |
| User IDs | Yes | App functionality, account management | Yes |
| Photos | Yes | App functionality (check-in photos) | Optional |
| Other in-app messages (chat, comments, nudges) | Yes | App functionality | Optional |
| Other user-generated content (habits, goals, check-ins, notes) | Yes | App functionality | Yes |
| Health and fitness | No: habits are free text, and the app does not ask for health data | | |
| App interactions (reactions, check-in history) | Yes | App functionality | Yes |
| Device or other IDs (push token) | Yes | App functionality (notifications) | Optional |
| Location, contacts, calendar, financial info, web browsing, audio, files | No | | |

The camera is used for check-in photos and for scanning invite codes; a scanned code is read on the device.

## Closed testing

- Track: Closed testing (Alpha), available in India, with the circle's Google accounts as testers.
- A personal developer account created after 13 November 2023 needs 12 testers opted in for 14 days in a row before it can apply for production access.
- Release notes for the first build: "First test build of Grow2gether."
