/** `7:05` or `07.05` as `07:05`; null if it is not a time of day. */
export function parseTime(text: string): string | null {
  const match = text.trim().match(/^(\d{1,2})[:.](\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/** A stored time such as `22:30:00` without its seconds: `22:30`. */
export function clockTime(stored: string): string {
  return stored.slice(0, 5);
}
