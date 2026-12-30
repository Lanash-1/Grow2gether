// Deletes the account of whoever calls it.
//
// Their photos go first, through the storage service, because deleting rows
// in the database leaves the files behind. Then the account itself goes, and
// the database removes everything that hangs off it: profile, habits,
// check-ins, goals, messages, comments, reactions, memberships and devices.
// A circle they own passes to its longest-standing member, or goes with them
// if nobody else is in it.
//
// The caller proves who they are with their own session, and has to send
// {"confirm": "DELETE"}, so nothing triggers this by accident. If the photos
// cannot all be deleted the account is kept, and trying again picks up where
// it stopped.

import { adminClient } from '../_shared/admin.ts';
import { purgeFolder } from './purge.ts';

/** Where check-in and goal photos live, each person's under a folder named by their id. */
const BUCKET = 'checkin-photos';

// The web app calls this from the browser. Access is by session token, not by
// cookie, so any origin may ask.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const token = /^Bearer\s+(\S+)$/i.exec(request.headers.get('Authorization') ?? '')?.[1];
  if (!token) return json({ error: 'not_signed_in' }, 401);

  const admin = adminClient();
  const who = await admin.auth.getUser(token);
  if (who.error || !who.data.user) return json({ error: 'not_signed_in' }, 401);
  const userId = who.data.user.id;

  const body: unknown = await request.json().catch(() => null);
  if ((body as { confirm?: unknown } | null)?.confirm !== 'DELETE') {
    return json({ error: 'not_confirmed' }, 400);
  }

  const photos = admin.storage.from(BUCKET);
  try {
    await purgeFolder(
      {
        list: async (path, limit) => {
          const { data, error } = await photos.list(path, { limit });
          if (error) throw error;
          return data ?? [];
        },
        remove: async (paths) => {
          const { error } = await photos.remove(paths);
          if (error) throw error;
        },
      },
      userId,
    );
  } catch (error) {
    console.error('Could not delete photos', error);
    return json({ error: 'photos_not_deleted' }, 500);
  }

  const gone = await admin.auth.admin.deleteUser(userId);
  if (gone.error) {
    console.error('Could not delete the account', gone.error);
    return json({ error: 'account_not_deleted' }, 500);
  }
  return json({ deleted: true });
});
