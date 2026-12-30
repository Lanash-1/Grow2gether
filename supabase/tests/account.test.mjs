import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { cleanUp, failure, forget, makeUser, ok, sql, visitor } from './helpers.mjs';

// Account deletion, end to end: the deployed `delete-account` function, the
// storage service and the database's own cleanup.

const habitFields = {
  p_title: 'Read',
  p_emoji: '📚',
  p_color: 'sky',
  p_kind: 'check',
  p_target: null,
  p_unit: null,
  p_schedule_type: 'daily',
  p_weekdays: null,
  p_times_per_week: null,
  p_reminder_times: [],
};

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const jpeg = () => new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' });

/** Calls the function as `user` and resolves to the status and body of its answer. */
async function deleteAccount(user, body) {
  return answerOf(user.client, body);
}

async function answerOf(client, body) {
  const { data, error } = await client.functions.invoke('delete-account', { body });
  if (!error) return { status: 200, body: data };
  const response = error.context;
  return { status: response.status, body: await response.json() };
}

const count = (query) => Number(sql(query)[0].n);
const photosOf = (user) =>
  count(`select count(*) as n from storage.objects
         where bucket_id = 'checkin-photos' and name like '${user.id}/%'`);

let leaver, stayer, circle, habit, kept;

before(async () => {
  [leaver, stayer] = await Promise.all([makeUser('Leaver'), makeUser('Stayer')]);
  circle = await ok(leaver.client.rpc('create_circle', { p_name: 'Left behind' }));
  await ok(stayer.client.rpc('join_circle', { p_code: circle.invite_code }));

  // The leaver: a shared habit with a photo check-in, a second photo that is
  // attached to nothing, a message and a comment.
  habit = await ok(
    leaver.client.rpc('create_habit', { ...habitFields, p_circle_ids: [circle.id] }),
  );
  const photos = leaver.client.storage.from('checkin-photos');
  const attached = `${leaver.id}/${habit.id}/${today}-1.jpg`;
  await ok(photos.upload(attached, jpeg(), { contentType: 'image/jpeg' }));
  await ok(photos.upload(`${leaver.id}/${habit.id}/stray.jpg`, jpeg(), { contentType: 'image/jpeg' }));
  await ok(
    leaver.client.rpc('check_in', { p_habit_id: habit.id, p_date: today, p_photo_path: attached }),
  );
  await ok(leaver.client.rpc('send_message', { p_circle_id: circle.id, p_body: 'Bye for now' }));

  // The stayer: a habit and a photo of their own, which must survive.
  kept = await ok(
    stayer.client.rpc('create_habit', { ...habitFields, p_title: 'Run', p_circle_ids: [circle.id] }),
  );
  await ok(
    stayer.client.storage
      .from('checkin-photos')
      .upload(`${stayer.id}/${kept.id}/${today}-1.jpg`, jpeg(), { contentType: 'image/jpeg' }),
  );
  await ok(stayer.client.rpc('send_message', { p_circle_id: circle.id, p_body: 'See you' }));
});

after(async () => {
  await stayer.client.storage.from('checkin-photos').remove([`${stayer.id}/${kept.id}/${today}-1.jpg`]);
  cleanUp();
});

test('nothing is deleted without a session, or without the confirmation', async () => {
  const stranger = await answerOf(visitor(), { confirm: 'DELETE' });
  assert.equal(stranger.status, 401);
  assert.equal(stranger.body.error, 'not_signed_in');

  for (const body of [undefined, {}, { confirm: 'delete' }, { confirm: true }]) {
    const answer = await deleteAccount(leaver, body);
    assert.equal(answer.status, 400);
    assert.equal(answer.body.error, 'not_confirmed');
  }
  assert.equal(count(`select count(*) as n from auth.users where id = '${leaver.id}'`), 1);
  assert.equal(photosOf(leaver), 2);
});

test('deleting an account removes the person, their rows and their photos, and nobody else’s', async () => {
  assert.deepEqual(await deleteAccount(leaver, { confirm: 'DELETE' }), {
    status: 200,
    body: { deleted: true },
  });
  forget(leaver);

  // The person and everything that was theirs.
  assert.equal(count(`select count(*) as n from auth.users where id = '${leaver.id}'`), 0);
  for (const [table, column] of [
    ['profiles', 'id'],
    ['habits', 'owner_id'],
    ['checkins', 'user_id'],
    ['circle_members', 'user_id'],
    ['messages', 'sender_id'],
    ['feed_events', 'actor_id'],
    ['xp_events', 'user_id'],
    ['user_settings', 'user_id'],
  ]) {
    assert.equal(
      count(`select count(*) as n from public.${table} where ${column} = '${leaver.id}'`),
      0,
      `${table} still holds rows of the deleted person`,
    );
  }
  assert.equal(photosOf(leaver), 0);

  // The circle carries on under the person who stayed, with what is theirs.
  const [row] = await ok(stayer.client.from('circles').select('owner_id').eq('id', circle.id));
  assert.equal(row.owner_id, stayer.id);
  assert.equal(photosOf(stayer), 1);
  assert.equal((await ok(stayer.client.from('habits').select('id').eq('id', kept.id))).length, 1);
  const messages = await ok(
    stayer.client.from('messages').select('body').eq('circle_id', circle.id),
  );
  assert.deepEqual(messages.map((message) => message.body), ['See you']);
});

test('a deleted person’s old session opens nothing', async () => {
  // The token itself has not expired yet; the account behind it is gone.
  assert.deepEqual(await ok(leaver.client.from('habits').select('id')), []);
  await failure(leaver.client.rpc('create_circle', { p_name: 'Ghost' }));
  const again = await deleteAccount(leaver, { confirm: 'DELETE' });
  assert.equal(again.status, 401);
});
