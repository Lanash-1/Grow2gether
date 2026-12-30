import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { cleanUp, deleteAccount, failure, makeUser, ok } from './helpers.mjs';

let ana, ben, cy, outsider, circle;

before(async () => {
  [ana, ben, cy, outsider] = await Promise.all([
    makeUser('Ana'),
    makeUser('Ben'),
    makeUser('Cy'),
    makeUser('Outsider'),
  ]);
  circle = await ok(ana.client.rpc('create_circle', { p_name: '  Gym crew ', p_emoji: '💪', p_color: 'coral' }));
});

after(cleanUp);

test('creating a circle makes the creator its owner and first member', async () => {
  assert.equal(circle.name, 'Gym crew');
  assert.equal(circle.owner_id, ana.id);
  assert.equal(circle.timezone, 'Asia/Kolkata');
  assert.match(circle.invite_code, /^[A-HJ-NP-Z2-9]{8}$/);
  const members = await ok(ana.client.from('circle_members').select('user_id'));
  assert.deepEqual(members.map((m) => m.user_id), [ana.id]);
});

test('someone without a profile cannot create or join a circle', async () => {
  const ghost = await makeUser('Ghost', { onboard: false });
  assert.match(await failure(ghost.client.rpc('create_circle', { p_name: 'Nope' })), /profile/);
  assert.match(await failure(ghost.client.rpc('join_circle', { p_code: circle.invite_code })), /profile/);
});

test('a non-member sees nothing of the circle but can preview it with the code', async () => {
  assert.deepEqual(await ok(ben.client.from('circles').select('id')), []);
  assert.deepEqual(await ok(ben.client.from('circle_members').select('user_id')), []);
  assert.deepEqual(await ok(ben.client.from('profiles').select('id').eq('id', ana.id)), []);

  const [preview] = await ok(ben.client.rpc('preview_circle', { p_code: circle.invite_code.toLowerCase() }));
  assert.equal(preview.name, 'Gym crew');
  assert.equal(preview.member_count, 1);
  assert.equal(preview.is_member, false);
  assert.deepEqual(await ok(ben.client.rpc('preview_circle', { p_code: 'ZZZZZZZZ' })), []);
});

test('joining accepts a loosely typed code and is idempotent', async () => {
  const code = circle.invite_code;
  const typed = `${code.slice(0, 4).toLowerCase()}-${code.slice(4)} `;
  assert.equal((await ok(ben.client.rpc('join_circle', { p_code: typed }))).id, circle.id);
  assert.equal((await ok(ben.client.rpc('join_circle', { p_code: code }))).id, circle.id);
  assert.match(await failure(cy.client.rpc('join_circle', { p_code: 'ZZZZZZZZ' })), /does not match/);

  const members = await ok(ben.client.from('circle_members').select('user_id').eq('circle_id', circle.id));
  assert.equal(members.length, 2);
});

test('circle mates can read each other\'s profiles; outsiders cannot', async () => {
  const seen = await ok(ben.client.from('profiles').select('id, display_name').eq('id', ana.id));
  assert.equal(seen[0]?.display_name, 'Ana');
  assert.deepEqual(await ok(outsider.client.from('profiles').select('id').eq('id', ana.id)), []);
});

test('clients cannot write circles or memberships directly', async () => {
  await failure(ben.client.from('circles').update({ name: 'Hacked' }).eq('id', circle.id));
  await failure(outsider.client.from('circle_members').insert({ circle_id: circle.id, user_id: outsider.id }));
  await failure(ben.client.from('circle_members').delete().eq('circle_id', circle.id).eq('user_id', ana.id));
  await failure(ben.client.rpc('assert_circle_owner', { p_circle_id: circle.id }));
});

test('only the owner can rename, reset the code, remove members or delete', async () => {
  const args = { p_circle_id: circle.id };
  assert.match(await failure(ben.client.rpc('update_circle', { ...args, p_name: 'X', p_emoji: '🌱', p_color: 'leaf' })), /owner/);
  assert.match(await failure(ben.client.rpc('reset_invite_code', args)), /owner/);
  assert.match(await failure(ben.client.rpc('remove_circle_member', { ...args, p_user_id: ana.id })), /owner/);
  assert.match(await failure(ben.client.rpc('transfer_circle_ownership', { ...args, p_user_id: ben.id })), /owner/);
  assert.match(await failure(ben.client.rpc('delete_circle', args)), /owner/);

  const renamed = await ok(ana.client.rpc('update_circle', { ...args, p_name: 'Gym gang', p_emoji: '🏋️', p_color: 'sky' }));
  assert.equal(renamed.name, 'Gym gang');
});

test('resetting the invite code retires the old one', async () => {
  const old = circle.invite_code;
  const fresh = await ok(ana.client.rpc('reset_invite_code', { p_circle_id: circle.id }));
  assert.notEqual(fresh, old);
  assert.match(await failure(cy.client.rpc('join_circle', { p_code: old })), /does not match/);
  assert.equal((await ok(cy.client.rpc('join_circle', { p_code: fresh }))).id, circle.id);
  circle.invite_code = fresh;
});

test('the owner removes a member, who then loses access', async () => {
  assert.match(await failure(ana.client.rpc('remove_circle_member', { p_circle_id: circle.id, p_user_id: ana.id })), /leave/);
  await ok(ana.client.rpc('remove_circle_member', { p_circle_id: circle.id, p_user_id: cy.id }));
  assert.deepEqual(await ok(cy.client.from('circles').select('id')), []);
});

test('the owner must hand over before leaving; a member just leaves', async () => {
  const args = { p_circle_id: circle.id };
  assert.match(await failure(ana.client.rpc('leave_circle', args)), /Hand the circle/);
  assert.match(await failure(ana.client.rpc('transfer_circle_ownership', { ...args, p_user_id: outsider.id })), /not in this circle/);

  await ok(ana.client.rpc('transfer_circle_ownership', { ...args, p_user_id: ben.id }));
  await ok(ana.client.rpc('leave_circle', args));
  const [row] = await ok(ben.client.from('circles').select('owner_id').eq('id', circle.id));
  assert.equal(row.owner_id, ben.id);
  assert.deepEqual(await ok(ana.client.from('circles').select('id')), []);
});

test('the last person leaving deletes the circle', async () => {
  await ok(ben.client.rpc('leave_circle', { p_circle_id: circle.id }));
  assert.deepEqual(await ok(ben.client.rpc('preview_circle', { p_code: circle.invite_code })), []);
});

test('a circle holds at most 12 people', async () => {
  const full = await ok(ana.client.rpc('create_circle', { p_name: 'Full house' }));
  const joiners = await Promise.all(Array.from({ length: 12 }, (_, i) => makeUser(`J${i}`)));
  const results = await Promise.all(
    joiners.map((j) => j.client.rpc('join_circle', { p_code: full.invite_code })),
  );
  const refused = results.filter((r) => r.error);
  assert.equal(refused.length, 1);
  assert.match(refused[0].error.message, /full/);
  const members = await ok(ana.client.from('circle_members').select('user_id').eq('circle_id', full.id));
  assert.equal(members.length, 12);
});

test('deleting an account hands owned circles to the longest-standing member', async () => {
  const owner = await makeUser('Leaver');
  const heir = await makeUser('Heir');
  const shared = await ok(owner.client.rpc('create_circle', { p_name: 'Inherited' }));
  const solo = await ok(owner.client.rpc('create_circle', { p_name: 'Solo' }));
  await ok(heir.client.rpc('join_circle', { p_code: shared.invite_code }));

  deleteAccount(owner);

  const [row] = await ok(heir.client.from('circles').select('owner_id').eq('id', shared.id));
  assert.equal(row.owner_id, heir.id);
  assert.deepEqual(await ok(heir.client.rpc('preview_circle', { p_code: solo.invite_code })), []);
});
