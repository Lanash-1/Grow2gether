import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { cleanUp, makeUser, ok, sql } from './helpers.mjs';

const KINDS = ['sprout', 'pebble', 'ember', 'drop', 'puff', 'spike', 'cap', 'nova'];

let ana, ben;

before(async () => {
  [ana, ben] = await Promise.all([makeUser('Ana'), makeUser('Ben')]);
});

after(cleanUp);

const profileOf = (reader, user) =>
  ok(reader.client.from('profiles').select('*').eq('id', user.id).maybeSingle());
const change = (user, target, changes) =>
  user.client.from('profiles').update(changes).eq('id', target.id).select();
/** The Postgres error code of a call that must fail. */
async function codeOf(promise) {
  const { data, error } = await promise;
  if (!error) throw new Error(`Expected an error, got ${JSON.stringify(data)}`);
  return error.code;
}

test('a person can be any of the eight characters', async () => {
  for (const kind of KINDS) {
    const [row] = await ok(change(ana, ana, { character_kind: kind }));
    assert.equal(row.character_kind, kind);
  }
});

test('a character or color that does not exist is refused', async () => {
  assert.equal(await codeOf(change(ana, ana, { character_kind: 'dragon' })), '23514');
  assert.equal(await codeOf(change(ana, ana, { character_color: 'black' })), '23514');
});

test('names are trimmed, and may not be empty or too long', async () => {
  const [row] = await ok(change(ana, ana, { display_name: '  Ana B  ', character_name: ' Twig ' }));
  assert.equal(row.display_name, 'Ana B');
  assert.equal(row.character_name, 'Twig');

  assert.equal(await codeOf(change(ana, ana, { display_name: '   ' })), '23514');
  assert.equal(await codeOf(change(ana, ana, { character_name: 'x'.repeat(25) })), '23514');
});

test('a person cannot change someone else, or their own XP', async () => {
  const before = await sql(`select character_name, xp from public.profiles where id = '${ben.id}'`);
  // The row is out of reach, so nothing is updated and nothing comes back.
  assert.deepEqual(await ok(change(ana, ben, { character_name: 'Hacked' })), []);
  const after = await sql(`select character_name, xp from public.profiles where id = '${ben.id}'`);
  assert.deepEqual(after, before);

  assert.equal(await codeOf(change(ana, ana, { xp: 5000 })), '42501');
});

test('circle-mates see the new look; strangers see nothing', async () => {
  assert.equal(await profileOf(ben, ana), null);

  const circle = await ok(ana.client.rpc('create_circle', { p_name: 'Lookers' }));
  await ok(ben.client.rpc('join_circle', { p_code: circle.invite_code }));
  await ok(change(ana, ana, { character_kind: 'nova', character_color: 'sun' }));

  const seen = await profileOf(ben, ana);
  assert.equal(seen.character_kind, 'nova');
  assert.equal(seen.character_color, 'sun');
});

test('a changed look is announced to the person and to each of their circles', async () => {
  const circles = await sql(
    `select circle_id from public.circle_members where user_id = '${ana.id}'`,
  );
  const topics = [`user:${ana.id}`, ...circles.map((row) => `circle:${row.circle_id}`)];
  const count = async () => {
    const rows = await sql(
      `select topic, payload ->> 'kind' as kind from realtime.messages
       where topic in (${topics.map((topic) => `'${topic}'`).join(', ')})
         and payload ->> 'kind' in ('profile', 'people')`,
    );
    return rows.length;
  };

  const start = await count();
  await ok(change(ana, ana, { character_name: 'Comet' }));
  assert.equal(await count(), start + topics.length);

  // Saving the same look again, or changing something that is not shown, says nothing.
  await ok(change(ana, ana, { character_name: 'Comet' }));
  await ok(change(ana, ana, { timezone: 'Asia/Tokyo' }));
  assert.equal(await count(), start + topics.length);
});
