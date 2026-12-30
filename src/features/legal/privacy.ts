// The privacy policy, as data, so the page and anything that checks it read
// the same text. Every statement here describes what the app actually does;
// change the text when the behavior changes.

export type PolicySection = {
  title: string;
  /** Running text. */
  paragraphs?: string[];
  /** A list, shown with bullets after the paragraphs. */
  points?: string[];
};

/** When the policy last changed, as shown to readers. */
export const PRIVACY_UPDATED = '30 December 2026';

export const PRIVACY_POLICY: PolicySection[] = [
  {
    title: 'In short',
    paragraphs: [
      'Grow2gether helps you keep habits and goals going together with people you choose. It stores what you put in so that it can show it to you and to the circles you share it with. There are no ads and no tracking, and your data is never sold.',
    ],
  },
  {
    title: 'What is stored',
    points: [
      'Your account: the name, email address and profile picture link that Google passes on when you sign in. Your email address is only used to recognise you; nobody else in the app sees it.',
      'Your profile: the name you choose, your buddy (its kind, name and color), your time zone, and the XP and level you earn.',
      'What you track: habits, check-ins with their notes and photos, goals, milestones and progress updates.',
      'What you do with others: the circles you are in, chat messages, comments, reactions, nudges and challenges.',
      'Your devices: for each phone or browser where you turn notifications on, the address notifications are sent to, along with your notification settings.',
    ],
  },
  {
    title: 'What is kept on your device',
    paragraphs: [
      'So that the app opens and takes check-ins without a connection, your phone or browser keeps a copy of your own habits, goals, circles and inbox, and any check-ins waiting to be sent. The copy is removed when you sign out or delete your account, and is not kept longer than a week without being refreshed.',
    ],
  },
  {
    title: 'What is not collected',
    paragraphs: [
      'No location, no contacts, no advertising identifiers, and no analytics about how you use the app. The camera is used only when you take a photo for a check-in or scan an invite code, and a scanned code is read on your device.',
    ],
  },
  {
    title: 'Who sees what',
    points: [
      'A habit or goal is private until you share it with a circle. From then on the members of that circle see it: its name, your progress and streak, and the notes and photos you add.',
      'Members of your circles see your name, your buddy and your level.',
      'Chat messages, comments and reactions are seen by the members of the circle they were posted in.',
      'Nobody outside your circles sees anything. There are no public profiles.',
    ],
  },
  {
    title: 'Services that handle your data',
    points: [
      'Supabase stores the database and the photos, and runs sign-in.',
      'Google signs you in, and delivers notifications to Android phones through Firebase Cloud Messaging.',
      'Notifications to a browser travel through the push service of that browser’s maker (Google, Mozilla, Apple or Microsoft), encrypted so that only your browser can read them.',
    ],
  },
  {
    title: 'How long it is kept',
    paragraphs: [
      'Your data is kept for as long as you have an account. Along the way you can take back today’s check-in, delete a goal, a progress update, a message or a comment, and stop sharing or archive a habit.',
      'Deleting your account removes your profile, habits, check-ins, photos, goals, messages, comments and reactions, and takes you out of your circles. It happens straight away and cannot be undone. A circle you own passes to its longest-standing member, or is deleted if you are the only one in it.',
    ],
  },
  {
    title: 'Children',
    paragraphs: ['Grow2gether is not meant for children under 13.'],
  },
  {
    title: 'Changes',
    paragraphs: [
      'If this policy changes, the new version is published on this page with a new date.',
    ],
  },
];
