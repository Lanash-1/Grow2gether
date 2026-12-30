import { levelForXp } from '../profile/levels.ts';
import { describeXp, type XpEntry } from '../xp/history.ts';

/** Something worth stopping for: shown as a dialog with the person's buddy. */
export type Moment = {
  /** Stable for one moment, so it is never shown twice. */
  key: string;
  /** Small line above the title, such as `Level up`. */
  eyebrow: string;
  title: string;
  body: string;
};

/** XP that has just arrived, shown as a passing toast. */
export type XpGain = {
  amount: number;
  /** What it was for, most recent first, at most two. */
  reasons: string[];
};

/** When the newest of these entries was written, or '' if there are none. */
export function newestAt(entries: readonly XpEntry[]): string {
  return entries.reduce((newest, entry) => (entry.created_at > newest ? entry.created_at : newest), '');
}

/**
 * Entries written after `since`, the newest one already accounted for.
 *
 * Going by time rather than by which entries were seen matters when XP is
 * taken back: the ledger is read a few entries at a time, so removing one
 * brings an older one into view, and that one is not news.
 */
export function freshEntries(entries: readonly XpEntry[], since: string): XpEntry[] {
  return entries.filter((entry) => entry.created_at > since);
}

/** Sums up entries that arrived together. Null when there is nothing to show. */
export function gainFrom(entries: readonly XpEntry[]): XpGain | null {
  const amount = entries.reduce((sum, entry) => sum + entry.amount, 0);
  if (amount <= 0) return null;
  const reasons: string[] = [];
  const latestFirst = [...entries].sort((a, b) => b.created_at.localeCompare(a.created_at));
  for (const entry of latestFirst) {
    const reason = describeXp(entry.kind);
    if (!reasons.includes(reason)) reasons.push(reason);
  }
  return { amount, reasons: reasons.slice(0, 2) };
}

/** Whether these entries include the bonus for finishing everything planned today. */
export function finishedTheDay(entries: readonly XpEntry[]): boolean {
  return entries.some((entry) => entry.kind === 'day_complete');
}

/**
 * The entries that deserve a dialog of their own: a streak reaching a
 * milestone and a goal achieved. Oldest first, the order they happened in.
 */
export function momentsFrom(entries: readonly XpEntry[]): Moment[] {
  const moments: Moment[] = [];
  const oldestFirst = [...entries].sort((a, b) => a.created_at.localeCompare(b.created_at));
  for (const entry of oldestFirst) {
    if (entry.kind === 'streak_milestone') {
      // The label reads `📚 Read · 7-day streak`.
      const cut = entry.label?.lastIndexOf(' · ') ?? -1;
      const subject = cut > 0 ? entry.label!.slice(0, cut) : '';
      const streak = cut > 0 ? entry.label!.slice(cut + 3) : 'Streak milestone';
      moments.push({
        key: entry.id,
        eyebrow: 'Streak',
        title: `${streak}!`,
        body: subject ? `${subject} · +${entry.amount} XP` : `+${entry.amount} XP`,
      });
    } else if (entry.kind === 'goal_achieved') {
      moments.push({
        key: entry.id,
        eyebrow: 'Goal achieved',
        title: entry.label ?? 'You did it!',
        body: `That took real work. +${entry.amount} XP`,
      });
    }
  }
  return moments;
}

/** The moment for climbing a level, or null if the XP change did not cross one. */
export function levelUp(before: number, after: number, buddy: string): Moment | null {
  const reached = levelForXp(after);
  if (reached.level <= levelForXp(before).level) return null;
  return {
    key: `level:${reached.level}`,
    eyebrow: 'Level up',
    title: `Level ${reached.level} · ${reached.title}`,
    body:
      reached.xpToNext === null
        ? `${buddy} has grown all the way with you. This is the top level.`
        : `${buddy} is growing with you. ${reached.xpToNext} XP to the next level.`,
  };
}
