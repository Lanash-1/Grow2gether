// Shared setup for the database rule tests.
//
// The tests run against the linked Supabase project as anonymous test people,
// so they exercise the same policies and functions the app does. They need
// anonymous sign-ins enabled and the Supabase CLI linked (for cleanup).

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createClient } from '@supabase/supabase-js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

function readEnv() {
  const env = {};
  for (const line of readFileSync(resolve(root, '.env.local'), 'utf8').split('\n')) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match) env[match[1]] = match[2].trim();
  }
  return env;
}

const env = readEnv();

// Supabase allows only a few anonymous sign-ups per hour, so test people are
// kept between runs. Their sessions live in a git-ignored file; their data is
// wiped at the start and end of every run.
const poolFile = resolve(root, 'supabase/tests/.pool.json');
let pool = existsSync(poolFile) ? JSON.parse(readFileSync(poolFile, 'utf8')) : [];
const inUse = new Set();
let wiped = false;

function savePool() {
  writeFileSync(poolFile, JSON.stringify(pool, null, 2));
}
process.on('exit', savePool);

function newClient() {
  return createClient(env.EXPO_PUBLIC_SUPABASE_URL, env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** A client for someone who is not signed in. */
export function visitor() {
  return newClient();
}

/** Runs SQL as the database owner, for setup the API does not allow and for cleanup. */
export function sql(statement) {
  const out = execFileSync('supabase', ['db', 'query', '--linked', statement], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  const parsed = JSON.parse(out.slice(out.indexOf('{')));
  return parsed.rows ?? [];
}

/** Removes everything the pooled test people own, keeping their sign-ins. */
function wipe() {
  if (pool.length === 0) return;
  const ids = pool.map((entry) => `'${entry.id}'`).join(', ');
  sql(`delete from public.profiles where id in (${ids})`);
}

/** A signed-in client for a pooled person, or for a new one if the pool is used up. */
async function signIn() {
  if (!wiped) {
    wiped = true;
    wipe();
  }
  const client = newClient();
  for (const entry of pool) {
    if (inUse.has(entry.id)) continue;
    inUse.add(entry.id);
    const { data, error } = await client.auth.refreshSession({ refresh_token: entry.refreshToken });
    if (!error && data.session) {
      entry.refreshToken = data.session.refresh_token;
      return { client, id: entry.id };
    }
    pool = pool.filter((other) => other !== entry); // The session is gone; forget it.
  }

  const { data, error } = await client.auth.signInAnonymously();
  if (error) throw error;
  const entry = { id: data.user.id, refreshToken: data.session.refresh_token };
  pool.push(entry);
  inUse.add(entry.id);
  return { client, id: entry.id };
}

/** A signed-in test person, with a profile unless `onboard` is false. */
export async function makeUser(name, { timezone = 'Asia/Kolkata', onboard = true } = {}) {
  const { client, id } = await signIn();
  if (onboard) {
    const { error } = await client.from('profiles').insert({
      id,
      display_name: name,
      character_name: `${name}'s buddy`,
      timezone,
    });
    if (error) throw error;
  }
  return { client, id, name };
}

/** Deletes a test person's account outright, as account deletion would. */
export function deleteAccount(user) {
  sql(`delete from auth.users where is_anonymous and id = '${user.id}'`);
  pool = pool.filter((entry) => entry.id !== user.id);
}

/** Drops a test person whose account no longer exists, so they are not signed in again. */
export function forget(user) {
  pool = pool.filter((entry) => entry.id !== user.id);
  inUse.delete(user.id);
}

/** Call from `after`: wipes the test data and remembers the sessions for the next run. */
export function cleanUp() {
  wipe();
  inUse.clear();
  savePool();
}

/** The value of a call that must succeed. */
export async function ok(promise) {
  const { data, error } = await promise;
  if (error) throw new Error(`${error.code ?? ''} ${error.message}`);
  return data;
}

/** The error message of a call that must fail. */
export async function failure(promise) {
  const { data, error } = await promise;
  if (!error) throw new Error(`Expected an error, got ${JSON.stringify(data)}`);
  return error.message;
}
