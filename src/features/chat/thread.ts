import {
  addDays,
  formatDate,
  formatDay,
  localDateIn,
  localTimeIn,
  type LocalDate,
} from '../../lib/dates.ts';

/** The parts of a chat message the thread is laid out from. */
export type ThreadMessage = {
  id: string;
  sender_id: string;
  created_at: string;
};

/** Messages from one person this close together read as one run. */
const RUN_GAP_MS = 5 * 60_000;

export type ThreadRow<M extends ThreadMessage> =
  | { type: 'day'; key: string; label: string }
  | {
      type: 'message';
      key: string;
      message: M;
      mine: boolean;
      /** Opens a run: the sender's name and character are shown with it. */
      opens: boolean;
      /** Closes a run: the time is shown under it. */
      closes: boolean;
      /** When it was sent, such as `07:05`. */
      time: string;
    };

/** A heading for a day in the thread: `Today`, `Yesterday`, `Mon, 4 Jan`, or with the year. */
export function dayLabel(date: LocalDate, today: LocalDate): string {
  if (date === today) return 'Today';
  if (date === addDays(today, -1)) return 'Yesterday';
  return date.slice(0, 4) === today.slice(0, 4) ? formatDay(date) : formatDate(date);
}

/**
 * Lays a chat out for reading. `messages` come oldest first. Each day opens
 * with a heading, and messages one person sent within a few minutes of each
 * other form a run that carries their name once and the time once.
 */
export function threadRows<M extends ThreadMessage>(
  messages: readonly M[],
  userId: string | undefined,
  timezone: string,
  today: LocalDate,
): ThreadRow<M>[] {
  const rows: ThreadRow<M>[] = [];
  const days = messages.map((message) => localDateIn(timezone, new Date(message.created_at)));

  /** Whether the message at `index` continues the run of the one before it. */
  const continues = (index: number): boolean => {
    if (index <= 0 || index >= messages.length) return false;
    const [before, message] = [messages[index - 1], messages[index]];
    return (
      before.sender_id === message.sender_id &&
      days[index - 1] === days[index] &&
      Date.parse(message.created_at) - Date.parse(before.created_at) <= RUN_GAP_MS
    );
  };

  messages.forEach((message, index) => {
    if (index === 0 || days[index] !== days[index - 1]) {
      rows.push({ type: 'day', key: `day:${days[index]}`, label: dayLabel(days[index], today) });
    }
    rows.push({
      type: 'message',
      key: message.id,
      message,
      mine: message.sender_id === userId,
      opens: !continues(index),
      closes: !continues(index + 1),
      time: localTimeIn(timezone, new Date(message.created_at)),
    });
  });
  return rows;
}
