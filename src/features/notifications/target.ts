import type { NotificationTarget } from './links.ts';

/**
 * What a push carries for the app, set by the dispatcher and read when the
 * notification is opened. Null if the fields are not a push of ours.
 *
 * Depending on how the message was delivered, the fields arrive as an object
 * or as JSON text under `body`.
 */
export function targetOf(data: unknown): NotificationTarget | null {
  let fields = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  if (typeof fields.body === 'string') {
    try {
      const parsed: unknown = JSON.parse(fields.body);
      if (!parsed || typeof parsed !== 'object') return null;
      fields = parsed as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  if (typeof fields.type !== 'string') return null;
  return {
    type: fields.type,
    circle_id: typeof fields.circleId === 'string' ? fields.circleId : null,
    habit_id: typeof fields.habitId === 'string' ? fields.habitId : null,
  };
}

/** A key written in unpadded URL-safe base64, as bytes. Null if it is not that. */
export function keyBytes(text: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]+$/.test(text)) return null;
  try {
    const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

/** Whether two keys are the same bytes. */
export function sameBytes(a: ArrayBuffer | null | undefined, b: Uint8Array): boolean {
  if (!a) return false;
  const left = new Uint8Array(a);
  return left.length === b.length && left.every((byte, i) => byte === b[i]);
}
