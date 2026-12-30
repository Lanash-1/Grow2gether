import { addDays, formatShortDate, type LocalDate } from '../../lib/dates.ts';

/** One member's week in a circle. */
export type Standing = {
  user_id: string;
  /** Check-ins planned so far, on habits shared with the circle. */
  scheduled: number;
  /** Of those, the ones done. */
  done: number;
  /** Every check-in made, which breaks ties. */
  checkins: number;
  /** Place on the board, or null with too little planned to be ranked. */
  rank: number | null;
};

/** A week as it was frozen on the Monday after. */
export type Recap = {
  standings: Standing[];
  longestStreak: {
    user_id: string;
    emoji: string;
    title: string;
    streak: number;
    unit: 'day' | 'week';
  } | null;
  /** Scores in percent, the week before and this one. */
  mostImproved: { user_id: string; from: number; to: number } | null;
  mostSupportive: { user_id: string; count: number } | null;
  needsPush: string[];
};

/** Planned check-ins a member needs in a week to be ranked. */
export const RANK_MINIMUM = 3;

/** The share of what was planned that got done, as a whole percentage. */
export function percentOf(standing: Pick<Standing, 'scheduled' | 'done'>): number {
  return standing.scheduled > 0 ? Math.round((100 * standing.done) / standing.scheduled) : 0;
}

/** `1st`, `2nd`, `3rd`, `4th` and so on. */
export function ordinal(place: number): string {
  const tens = place % 100;
  if (tens >= 11 && tens <= 13) return `${place}th`;
  return `${place}${['th', 'st', 'nd', 'rd'][place % 10] ?? 'th'}`;
}

/** The week beginning on `weekStart`, such as `21–27 Dec` or `28 Dec – 3 Jan`. */
export function weekLabel(weekStart: LocalDate): string {
  const end = addDays(weekStart, 6);
  return weekStart.slice(0, 7) === end.slice(0, 7)
    ? `${Number(weekStart.slice(8))}–${formatShortDate(end)}`
    : `${formatShortDate(weekStart)} – ${formatShortDate(end)}`;
}

/** The board in order: ranked members best first, then those not ranked. */
export function split(standings: readonly Standing[]): {
  ranked: Standing[];
  unranked: Standing[];
} {
  return {
    ranked: standings
      .filter((s) => s.rank !== null)
      .sort((a, b) => a.rank! - b.rank! || b.checkins - a.checkins),
    unranked: standings
      .filter((s) => s.rank === null)
      .sort((a, b) => b.scheduled - a.scheduled || b.done - a.done),
  };
}

/** What a member did, such as `6 of 7 done`, or what keeps them off the board. */
export function describeStanding(standing: Standing): string {
  if (standing.scheduled === 0) return 'Nothing planned yet';
  const tally = `${standing.done} of ${standing.scheduled} done`;
  if (standing.rank !== null) return tally;
  const missing = RANK_MINIMUM - standing.scheduled;
  return `${tally} · ${missing} more to be ranked`;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const count = (value: unknown): number => (typeof value === 'number' ? value : 0);

/**
 * Reads a stored recap. Anything missing or misshapen is left out rather
 * than trusted, so a recap written by a later version still shows.
 */
export function parseRecap(data: unknown): Recap {
  const source = isRecord(data) ? data : {};
  const standings = (Array.isArray(source.standings) ? source.standings : [])
    .filter(isRecord)
    .filter((s) => typeof s.user_id === 'string')
    .map((s) => ({
      user_id: s.user_id as string,
      scheduled: count(s.scheduled),
      done: count(s.done),
      checkins: count(s.checkins),
      rank: typeof s.rank === 'number' ? s.rank : null,
    }));

  /** A highlight, if it names someone. */
  const about = (key: string): (Record<string, unknown> & { user_id: string }) | null => {
    const value = source[key];
    return isRecord(value) && typeof value.user_id === 'string'
      ? { ...value, user_id: value.user_id }
      : null;
  };
  const streak = about('longest_streak');
  const improved = about('most_improved');
  const supportive = about('most_supportive');

  return {
    standings,
    longestStreak: streak && {
      user_id: streak.user_id,
      emoji: typeof streak.emoji === 'string' ? streak.emoji : '',
      title: typeof streak.title === 'string' ? streak.title : '',
      streak: count(streak.streak),
      unit: streak.unit === 'week' ? 'week' : 'day',
    },
    mostImproved: improved && {
      user_id: improved.user_id,
      from: count(improved.from),
      to: count(improved.to),
    },
    mostSupportive: supportive && { user_id: supportive.user_id, count: count(supportive.count) },
    needsPush: (Array.isArray(source.needs_push) ? source.needs_push : []).filter(
      (id): id is string => typeof id === 'string',
    ),
  };
}

/** `Ana`, `Ana and Ben`, `Ana, Ben and Cy`. */
function listOf(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export type Highlight = {
  kind: 'streak' | 'improved' | 'supportive' | 'push';
  title: string;
  detail: string;
};

/**
 * The lines under a recap's board. `nameOf` gives a member's name; someone
 * it does not know, such as a member who has since left, is passed over.
 */
export function highlights(
  recap: Recap,
  nameOf: (userId: string) => string | undefined,
): Highlight[] {
  const lines: Highlight[] = [];
  const { longestStreak, mostImproved, mostSupportive } = recap;

  const streaker = longestStreak && nameOf(longestStreak.user_id);
  if (longestStreak && streaker) {
    const unit = longestStreak.streak === 1 ? longestStreak.unit : `${longestStreak.unit}s`;
    lines.push({
      kind: 'streak',
      title: 'Longest streak',
      detail: `${streaker} · ${longestStreak.streak} ${unit} of ${longestStreak.emoji} ${longestStreak.title}`,
    });
  }

  const climber = mostImproved && nameOf(mostImproved.user_id);
  if (mostImproved && climber) {
    lines.push({
      kind: 'improved',
      title: 'Most improved',
      detail: `${climber} · up from ${mostImproved.from}% to ${mostImproved.to}%`,
    });
  }

  const supporter = mostSupportive && nameOf(mostSupportive.user_id);
  if (mostSupportive && supporter) {
    lines.push({
      kind: 'supportive',
      title: 'Most supportive',
      detail: `${supporter} · ${mostSupportive.count} ${mostSupportive.count === 1 ? 'cheer or nudge' : 'cheers and nudges'}`,
    });
  }

  const names = recap.needsPush.map(nameOf).filter((name): name is string => !!name);
  if (names.length > 0) {
    lines.push({ kind: 'push', title: 'Could use a cheer this week', detail: listOf(names) });
  }
  return lines;
}
