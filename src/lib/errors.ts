/**
 * Text to show a person for a failed request. Messages raised on purpose by
 * our database functions (code P0001) are written for people and shown as is;
 * anything else gets a general message.
 */
export function messageOf(error: unknown, fallback = 'Something went wrong. Please try again.') {
  if (typeof error === 'object' && error !== null) {
    const { code, message } = error as { code?: unknown; message?: unknown };
    if (code === 'P0001' && typeof message === 'string') return message;
    if (typeof message === 'string' && /network|fetch/i.test(message)) {
      return 'You seem to be offline. Check your connection and try again.';
    }
  }
  return fallback;
}
