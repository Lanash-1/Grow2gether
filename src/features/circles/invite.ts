import { create } from 'zustand';

const webUrl = process.env.EXPO_PUBLIC_WEB_URL?.replace(/\/+$/, '');

/** `ABCD2345` shown as `ABCD 2345`, which is easier to read out and type. */
export function formatInviteCode(code: string): string {
  return `${code.slice(0, 4)} ${code.slice(4)}`;
}

/** Strips spaces, dashes and case from a typed code. */
export function normalizeInviteCode(text: string): string {
  return text.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

/**
 * The link that opens a circle's join page. It uses the web address when one
 * is configured, since chat apps only make https links tappable; otherwise it
 * falls back to the app's own scheme, which still works from a QR code.
 */
export function inviteLink(code: string): string {
  return webUrl ? `${webUrl}/join/${code}` : `grow2gether://join/${code}`;
}

/** The text handed to the share sheet. */
export function inviteMessage(circleName: string, code: string): string {
  const where = webUrl ? `${inviteLink(code)}\n\n` : '';
  return `Join my circle "${circleName}" on Grow2gether.\n\n${where}Invite code: ${formatInviteCode(code)}`;
}

/**
 * Whether a normalized code has the shape of an invite code: eight letters
 * and digits, without the ones that are easily mistaken for each other. It
 * says nothing about whether the code leads to a circle.
 */
export function looksLikeInviteCode(code: string): boolean {
  return /^[A-HJ-NP-Z2-9]{8}$/.test(code);
}

/** Pulls an invite code out of a scanned QR code: a join link or the bare code. */
export function inviteCodeFromScan(text: string): string | null {
  const fromLink = text.match(/\/join\/([A-Za-z0-9-]+)/);
  const code = normalizeInviteCode(fromLink ? fromLink[1] : text);
  return looksLikeInviteCode(code) ? code : null;
}

/** The link that opens a circle's join page in the installed app, whatever the web address is. */
export function appInviteLink(code: string): string {
  return `grow2gether://join/${code}`;
}

type PendingInvite = {
  /** An invite code opened before the person was signed in and onboarded. */
  code: string | null;
  set: (code: string | null) => void;
};

/** Remembers an invite across sign-in and onboarding, so it can be offered afterwards. */
export const usePendingInvite = create<PendingInvite>((set) => ({
  code: null,
  set: (code) => set({ code }),
}));
