import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { cleanUp, failure, makeUser, ok, sql } from './helpers.mjs';

let ana, ben, cy, dee, circle;

before(async () => {
  [ana, ben, cy, dee] = await Promise.all(
    ['Ana', 'Ben', 'Cy', 'Dee'].map((name) => makeUser(name)),
  );
  circle = await ok(ana.client.rpc('create_circle', { p_name: 'Talkers' }));
  await ok(ben.client.rpc('join_circle', { p_code: circle.invite_code }));
  await ok(cy.client.rpc('join_circle', { p_code: circle.invite_code }));
});

after(cleanUp);

const send = (user, body) =>
  user.client.rpc('send_message', { p_circle_id: circle.id, p_body: body });
const read = (user) => user.client.rpc('mark_chat_read', { p_circle_id: circle.id });
/** The circle's messages as `user` sees them, oldest first. */
const thread = async (user) =>
  (
    await ok(
      user.client
        .from('messages')
        .select('id, body, sender_id')
        .eq('circle_id', circle.id)
        .order('created_at'),
    )
  ).map((row) => row.body);
/** How many messages in the circle `user` has not read. */
const unread = async (user) =>
  (await ok(user.client.rpc('chat_unread'))).find((row) => row.circle_id === circle.id)?.unread;
/** The person's chat notifications, newest first. */
const inbox = (user) =>
  ok(
    user.client
      .from('notifications')
      .select('id, title, body, actor_id, read_at, push_state, push_note')
      .eq('type', 'chat')
      .order('created_at', { ascending: false }),
  );
/** Pretends the person last had the chat open `minutes` ago. */
const lastOpen = (user, minutes) =>
  sql(
    `update public.chat_reads set read_at = now() - interval '${minutes} minutes'
     where circle_id = '${circle.id}' and user_id = '${user.id}'`,
  );
/** Empties the chat and what was said about it. */
const reset = () =>
  sql(
    `delete from public.messages where circle_id = '${circle.id}';
     delete from public.chat_reads where circle_id = '${circle.id}';
     delete from public.notifications where circle_id = '${circle.id}' and type = 'chat'`,
  );

test('members write to the circle and read each other', async () => {
  await reset();
  const sent = await ok(send(ana, '  Morning, all!  '));
  assert.equal(sent.body, 'Morning, all!');
  assert.equal(sent.sender_id, ana.id);
  await ok(send(ben, 'Morning 👋'));

  assert.deepEqual(await thread(cy), ['Morning, all!', 'Morning 👋']);
  assert.deepEqual(await thread(dee), [], 'someone outside the circle sees nothing');
});

test('only members write, and only real messages', async () => {
  assert.equal(await failure(send(dee, 'Hello?')), 'You are not in that circle.');
  assert.equal(await failure(send(ana, '   ')), 'Write something first.');
  assert.equal(
    await failure(send(ana, 'x'.repeat(1001))),
    'Messages can be up to 1000 characters.',
  );
  await ok(send(ana, 'x'.repeat(1000)));

  const direct = await ana.client
    .from('messages')
    .insert({ circle_id: circle.id, sender_id: ana.id, body: 'Around the function' });
  assert.ok(direct.error, 'messages are written through send_message only');
});

test('what others wrote is unread until the chat is opened', async () => {
  await reset();
  await ok(send(ana, 'One'));
  await ok(send(ana, 'Two'));
  await ok(send(ben, 'Three'));

  assert.equal(await unread(ana), 1, 'her own messages are not unread, and sending reads');
  assert.equal(await unread(ben), 0, 'answering means having read');
  assert.equal(await unread(cy), 3);

  await ok(read(cy));
  assert.equal(await unread(cy), 0);
  await ok(send(ana, 'Four'));
  assert.equal(await unread(cy), 1);

  await ok(read(dee));
  assert.equal(
    sql(`select count(*)::int as n from public.chat_reads where user_id = '${dee.id}'`)[0].n,
    0,
    'someone outside the circle leaves no mark',
  );
});

test('a new message notifies the others once, then the notice keeps count', async () => {
  await reset();
  await ok(send(ana, 'Anyone up for a run?'));

  let [first, ...rest] = await inbox(ben);
  assert.equal(rest.length, 0);
  assert.equal(first.title, 'Ana in Talkers');
  assert.equal(first.body, 'Anyone up for a run?');
  assert.equal(first.actor_id, ana.id);
  assert.deepEqual(await inbox(ana), [], 'the sender is not told');

  await ok(send(cy, 'Me!'));
  await ok(send(ana, 'x'.repeat(200)));
  const again = await inbox(ben);
  assert.equal(again.length, 1, 'still one notice');
  assert.equal(again[0].id, first.id);
  assert.equal(again[0].title, '3 new messages in Talkers');
  assert.equal(again[0].body, `Ana: ${'x'.repeat(139)}…`);
  assert.equal(again[0].actor_id, ana.id);
});

test('reading the chat clears its notice, and the next message starts a new one', async () => {
  await reset();
  await ok(send(ana, 'First'));
  const [before] = await inbox(ben);
  assert.equal(before.read_at, null);

  await ok(read(ben));
  const [seen] = await inbox(ben);
  assert.ok(seen.read_at, 'opening the chat reads the notice');

  await ok(send(ana, 'While you are here'));
  assert.equal((await inbox(ben)).length, 1, 'someone with the chat open is not told');

  await lastOpen(ben, 10);
  await ok(send(ana, 'Later'));
  const later = await inbox(ben);
  assert.equal(later.length, 2);
  assert.equal(later[0].title, 'Ana in Talkers');
  assert.equal(later[0].body, 'Later');
  assert.equal(later[0].read_at, null);
});

test('chat can be switched off or the circle muted: the inbox still gets it', async () => {
  await reset();
  await ok(ben.client.rpc('update_settings', { p_muted_types: ['chat'] }));
  await ok(cy.client.rpc('set_circle_muted', { p_circle_id: circle.id, p_muted: true }));
  await ok(send(ana, 'Quiet please'));

  const [bens] = await inbox(ben);
  assert.equal(bens.push_state, 'skipped');
  assert.equal(bens.push_note, 'type_off');
  const [cys] = await inbox(cy);
  assert.equal(cys.push_state, 'skipped');
  assert.equal(cys.push_note, 'circle_muted');

  await ok(ben.client.rpc('update_settings', { p_muted_types: [] }));
  await ok(cy.client.rpc('set_circle_muted', { p_circle_id: circle.id, p_muted: false }));
});

test('a message is removed by its sender or the circle owner, with its notice', async () => {
  await reset();
  const bens = await ok(send(ben, 'Oops, wrong chat'));
  const cys = await ok(send(cy, 'Mine to keep'));
  assert.equal((await inbox(ana)).length, 1);

  assert.equal(
    await failure(cy.client.rpc('delete_message', { p_message_id: bens.id })),
    'That message is not yours to remove.',
  );
  assert.equal(
    await failure(dee.client.rpc('delete_message', { p_message_id: bens.id })),
    'That message is not yours to remove.',
  );

  await ok(ben.client.rpc('delete_message', { p_message_id: bens.id }));
  assert.deepEqual(await thread(ana), ['Mine to keep']);

  // Ana's notice quoted Cy's message, the latest; the owner removes it.
  await ok(ana.client.rpc('delete_message', { p_message_id: cys.id }));
  assert.deepEqual(await thread(ben), []);
  assert.deepEqual(await inbox(ana), [], 'removed words do not stay in an inbox');
});

test('leaving the circle closes the chat; coming back starts fresh', async () => {
  await reset();
  await ok(send(ana, 'Before Cy left'));
  await ok(read(cy));
  const kept = await ok(send(cy, 'Bye for now'));
  await ok(cy.client.rpc('leave_circle', { p_circle_id: circle.id }));

  assert.deepEqual(await thread(cy), [], 'no longer readable');
  assert.equal(await failure(send(cy, 'Still here?')), 'You are not in that circle.');
  assert.equal(
    await failure(cy.client.rpc('delete_message', { p_message_id: kept.id })),
    'That message is not yours to remove.',
  );
  assert.deepEqual(await thread(ana), ['Before Cy left', 'Bye for now'], 'what was said stays');

  await ok(send(ana, 'While Cy was away'));
  await ok(cy.client.rpc('join_circle', { p_code: circle.invite_code }));
  assert.equal(await unread(cy), 0, 'unread counts from the day they came back');
  assert.equal((await thread(cy)).length, 3, 'the history is there to read');
});

test('a flood of messages is slowed down', async () => {
  await reset();
  sql(
    `insert into public.messages (circle_id, sender_id, body)
     select '${circle.id}', '${ana.id}', 'Message ' || n from generate_series(1, 30) as n`,
  );
  assert.equal(await failure(send(ana, 'One more')), 'That is a lot of messages. Give it a minute.');
  await ok(send(ben, 'Ben is not held back'));
});
