import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { cleanUp, makeUser, ok, sql } from './helpers.mjs';

const TZ = 'Asia/Kolkata';

const addDays = (date, days) => {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
};
/** The date `offset` days from today in the test people's timezone, as YYYY-MM-DD. */
const day = (offset = 0) =>
  addDays(new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date()), offset);
/** Monday is 1, Sunday 7. */
const isoWeekday = (date) => ((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;

const thisMonday = addDays(day(), 1 - isoWeekday(day()));
const nextMonday = addDays(thisMonday, 7);
/** The Monday of the week that just ended: the one the tests fill in. */
const W = addDays(thisMonday, -7);
const LONG_AGO = addDays(W, -14);

const base = {
  p_title: 'Habit',
  p_emoji: '✅',
  p_color: 'leaf',
  p_kind: 'check',
  p_target: null,
  p_unit: null,
  p_schedule_type: 'daily',
  p_weekdays: null,
  p_times_per_week: null,
  p_reminder_times: [],
  p_circle_ids: [],
};

let ana, ben, cy, dee, eve, circle;

before(async () => {
  [ana, ben, cy, dee, eve] = await Promise.all(
    ['Ana', 'Ben', 'Cy', 'Dee', 'Eve'].map((name) => makeUser(name)),
  );
  circle = await ok(ana.client.rpc('create_circle', { p_name: 'Rankers' }));
  for (const user of [ben, cy, dee]) {
    await ok(user.client.rpc('join_circle', { p_code: circle.invite_code }));
  }
  longStanding(circle);
});

/** Makes a circle's members people who joined well before last week. */
function longStanding(c) {
  sql(
    `update public.circle_members set joined_at = now() - interval '30 days'
     where circle_id = '${c.id}'`,
  );
}

after(cleanUp);

/**
 * A habit with a past: when it began, when it was shared with its circles,
 * the days it was done on and, if it was, the day it was archived.
 */
async function habitWith(
  user,
  changes,
  { circles = [circle], start = LONG_AGO, sharedOn = start, done = [], archivedOn, at = '06:00' } = {},
) {
  const habit = await ok(
    user.client.rpc('create_habit', {
      ...base,
      ...changes,
      p_circle_ids: circles.map((c) => c.id),
    }),
  );
  const rows = done.map(
    (date, i) =>
      `('${habit.id}', '${user.id}', '${date}', 1, true,
        '${date}T${at}:00Z'::timestamptz + interval '${i} seconds')`,
  );
  const archived = archivedOn
    ? `, archived_at = '${archivedOn} 12:00'::timestamp at time zone '${TZ}'`
    : '';
  sql(`
    update public.habits set start_date = '${start}'${archived} where id = '${habit.id}';
    update public.habit_shares
    set created_at = '${sharedOn} 00:30'::timestamp at time zone '${TZ}'
    where habit_id = '${habit.id}';
    ${
      rows.length
        ? `insert into public.checkins (habit_id, user_id, local_date, value, completed, created_at)
           values ${rows.join(', ')};`
        : ''
    }
  `);
  return habit;
}

/** A circle's standings for a week, as the database works them out, best first. */
const standings = (c, week = W) =>
  sql(
    `select user_id, scheduled, done, checkins, rank
     from private.circle_standings('${c.id}', '${week}')
     order by rank nulls last, user_id`,
  );
const row = (user, scheduled, done, checkins, rank) => ({
  user_id: user.id,
  scheduled,
  done,
  checkins,
  rank,
});

test('a week is scored on what each member planned and did', async () => {
  // Ana: 6 of 7 daily, a 3-a-week habit done 4 times, and a habit she only
  // shared on the Friday and never did.
  const read = await habitWith(ana, { p_title: 'Read', p_emoji: '📚' }, {
    done: [0, 1, 2, 3, 4, 5].map((i) => addDays(W, i)),
  });
  await habitWith(
    ana,
    { p_title: 'Swim', p_schedule_type: 'weekly', p_times_per_week: 3 },
    { done: [0, 1, 2, 3].map((i) => addDays(W, i)) },
  );
  await habitWith(ana, { p_title: 'Late' }, { sharedOn: addDays(W, 4) });

  // Ben: Monday, Wednesday and Friday all done, a habit he gave up on the
  // Wednesday, one he keeps to himself, and one he shared only today.
  await habitWith(
    ben,
    { p_title: 'Gym', p_schedule_type: 'weekdays', p_weekdays: [1, 3, 5] },
    { done: [0, 2, 4].map((i) => addDays(W, i)) },
  );
  await habitWith(ben, { p_title: 'Dropped' }, {
    start: W,
    done: [W],
    archivedOn: addDays(W, 2),
  });
  await habitWith(ben, { p_title: 'Private' }, { circles: [] });
  await habitWith(ben, { p_title: 'Journal', p_emoji: '📓' }, {
    start: day(-10),
    sharedOn: day(),
    done: [-4, -3, -2, -1, 0].map((i) => day(i)),
  });

  // Cy began on the Saturday: two days are too few to be ranked.
  await habitWith(cy, { p_title: 'New' }, { start: addDays(W, 5), done: [addDays(W, 5)] });
  // Dee did one day of seven.
  const walk = await habitWith(dee, { p_title: 'Walk' }, { done: [addDays(W, 3)] });

  assert.deepEqual(await standings(circle), [
    row(ben, 5, 4, 4, 1),
    row(ana, 13, 9, 10, 2),
    row(dee, 7, 1, 1, 3),
    row(cy, 2, 1, 1, null),
  ]);

  // Support given during the week: Ben reacts twice and comments, Cy nudges.
  const events = await ok(
    ben.client
      .from('feed_events')
      .select('id')
      .eq('circle_id', circle.id)
      .eq('habit_id', read.id)
      .eq('kind', 'checkin')
      .limit(2),
  );
  const during = `'${addDays(W, 2)} 10:00'::timestamp at time zone '${TZ}'`;
  sql(`
    insert into public.reactions (event_id, user_id, emoji, created_at) values
      ('${events[0].id}', '${ben.id}', '🔥', ${during}),
      ('${events[1].id}', '${ben.id}', '👏', ${during}),
      ('${events[0].id}', '${ana.id}', '🎉', ${during}),
      ('${events[1].id}', '${dee.id}', '💪', now());
    insert into public.comments (event_id, user_id, body, created_at)
    values ('${events[0].id}', '${ben.id}', 'Keep going', ${during});
    insert into public.nudges (sender_id, recipient_id, habit_id, circle_id, local_date, message, created_at)
    values ('${cy.id}', '${dee.id}', '${walk.id}', '${circle.id}', '${addDays(W, 3)}', 'Go!', ${during});
    insert into public.weekly_recaps (circle_id, week_start, data) values (
      '${circle.id}', '${addDays(W, -7)}',
      '${JSON.stringify({
        standings: [row(ben, 10, 9, 9, 1), row(ana, 10, 3, 3, 2)],
        longest_streak: null,
        most_improved: null,
        most_supportive: null,
        needs_push: [],
      })}'
    );
  `);
});

test('the recap freezes the week, with its highlights', async () => {
  assert.deepEqual(sql(`select private.post_recap('${circle.id}', '${W}') as posted`), [
    { posted: true },
  ]);

  const [recap] = await ok(
    cy.client
      .from('weekly_recaps')
      .select('id, week_start, data')
      .eq('circle_id', circle.id)
      .eq('week_start', W),
  );
  assert.deepEqual(recap.data, {
    standings: [row(ben, 5, 4, 4, 1), row(ana, 13, 9, 10, 2), row(dee, 7, 1, 1, 3), row(cy, 2, 1, 1, null)],
    longest_streak: { user_id: ben.id, emoji: '📓', title: 'Journal', streak: 5, unit: 'day' },
    most_improved: { user_id: ana.id, from: 30, to: 69 },
    most_supportive: { user_id: ben.id, count: 3 },
    needs_push: [dee.id],
  });
  assert.deepEqual(await ok(eve.client.from('weekly_recaps').select('id')), [], 'members only');

  // It is a post by nobody, which people can still respond to.
  const posts = await ok(
    ana.client
      .from('feed_events')
      .select('id, actor_id, recap_id')
      .eq('circle_id', circle.id)
      .eq('kind', 'weekly_recap'),
  );
  assert.deepEqual(posts, [{ id: posts[0].id, actor_id: null, recap_id: recap.id }]);
  await ok(ben.client.rpc('toggle_reaction', { p_event_id: posts[0].id, p_emoji: '🎉' }));
  await ok(ana.client.rpc('add_comment', { p_event_id: posts[0].id, p_body: 'Good week!' }));

  // Everyone hears about it, each with their own result.
  const notice = async (user) =>
    (
      await ok(
        user.client
          .from('notifications')
          .select('title, body, circle_id, event_id')
          .eq('type', 'weekly_recap'),
      )
    ).map((n) => `${n.title} | ${n.body} | ${n.circle_id === circle.id && n.event_id === posts[0].id}`);
  assert.deepEqual(await notice(ben), [
    'Last week in Rankers | You came 1st with 80%. See how everyone did. | true',
  ]);
  assert.deepEqual(await notice(ana), ['Last week in Rankers | You did 69% and came 2nd of 3. | true']);
  assert.deepEqual(await notice(dee), ['Last week in Rankers | You did 14% and came 3rd of 3. | true']);
  assert.deepEqual(await notice(cy), [
    'Last week in Rankers | The weekly recap is in. See how everyone did. | true',
  ]);

  // A week is frozen once.
  assert.deepEqual(sql(`select private.post_recap('${circle.id}', '${W}') as posted`), [
    { posted: false },
  ]);
  assert.equal((await notice(ana)).length, 1);
});

test('leaving a circle takes a person out of its recaps', async () => {
  await ok(dee.client.rpc('leave_circle', { p_circle_id: circle.id }));
  const [recap] = await ok(
    ana.client.from('weekly_recaps').select('data').eq('circle_id', circle.id).eq('week_start', W),
  );
  assert.deepEqual(
    recap.data.standings.map((s) => s.user_id),
    [ben.id, ana.id, cy.id],
  );
  assert.deepEqual(recap.data.needs_push, []);
  assert.equal(recap.data.longest_streak.user_id, ben.id, 'the rest stays as it was');
});

test('ties go to more check-ins, then to whoever got there first', async () => {
  const ties = await ok(ana.client.rpc('create_circle', { p_name: 'Ties' }));
  for (const user of [ben, cy]) {
    await ok(user.client.rpc('join_circle', { p_code: ties.invite_code }));
  }
  const three = { p_schedule_type: 'weekdays', p_weekdays: [1, 2, 3] };
  const done = [0, 1, 2].map((i) => addDays(W, i));
  await habitWith(ana, three, { circles: [ties], done });
  await habitWith(ben, three, { circles: [ties], done, at: '05:00' });
  await habitWith(cy, three, { circles: [ties], done, at: '07:00' });
  // Ana is on 100% like the others, with more check-ins behind it.
  await habitWith(
    ana,
    { p_schedule_type: 'weekly', p_times_per_week: 1 },
    { circles: [ties], done: [addDays(W, 3), addDays(W, 4)] },
  );

  assert.deepEqual(await standings(ties), [
    row(ana, 4, 4, 5, 1),
    row(ben, 3, 3, 3, 2),
    row(cy, 3, 3, 3, 3),
  ]);
});

test('the running week counts today only once it is done', async () => {
  const live = await ok(ana.client.rpc('create_circle', { p_name: 'Live' }));
  await ok(ben.client.rpc('join_circle', { p_code: live.invite_code }));
  const board = async (user = ben) =>
    (await ok(user.client.rpc('circle_leaderboard', { p_circle_id: live.id })))
      .filter((r) => r.user_id === ana.id)
      .map((r) => `${r.done} of ${r.scheduled}, ${r.checkins} check-ins, rank ${r.rank}, from ${r.week_start}`);

  assert.deepEqual(await board(), [`0 of 0, 0 check-ins, rank null, from ${thisMonday}`]);

  const habit = await ok(
    ana.client.rpc('create_habit', { ...base, p_title: 'Today', p_circle_ids: [live.id] }),
  );
  await ok(
    ana.client.rpc('create_habit', {
      ...base,
      p_title: 'Sometime this week',
      p_schedule_type: 'weekly',
      p_times_per_week: 3,
      p_circle_ids: [live.id],
    }),
  );
  assert.deepEqual(await board(), [`0 of 0, 0 check-ins, rank null, from ${thisMonday}`]);

  await ok(ana.client.rpc('check_in', { p_habit_id: habit.id, p_date: day() }));
  assert.deepEqual(await board(), [`1 of 1, 1 check-ins, rank null, from ${thisMonday}`]);

  assert.equal((await ok(ben.client.rpc('circle_leaderboard', { p_circle_id: live.id }))).length, 2);
  assert.deepEqual(await board(eve), [], 'nothing for someone outside the circle');
});

test('recaps are posted from Monday 08:00 in the circle’s timezone, once', async () => {
  const timed = await ok(ana.client.rpc('create_circle', { p_name: 'Timed' }));
  const habit = await ok(
    ana.client.rpc('create_habit', { ...base, p_title: 'Today', p_circle_ids: [timed.id] }),
  );
  await ok(ana.client.rpc('check_in', { p_habit_id: habit.id, p_date: day() }));

  /** Runs the job for this circle as if it were `time` on `monday`, and lists its recaps. */
  const runAt = (monday, time) => {
    sql(
      `select private.generate_recaps(
         '${monday} ${time}'::timestamp at time zone '${TZ}', '${timed.id}'
       )`,
    );
    return sql(
      `select week_start::text, data -> 'standings' -> 0 ->> 'done' as done
       from public.weekly_recaps where circle_id = '${timed.id}'`,
    );
  };

  // The circle was not there last week, so this Monday brought nothing.
  assert.deepEqual(runAt(thisMonday, '09:00'), []);
  // Next Monday is about the week that is running now.
  assert.deepEqual(runAt(nextMonday, '07:45'), [], 'not before 08:00');
  assert.deepEqual(runAt(nextMonday, '08:00'), [{ week_start: thisMonday, done: '1' }]);
  assert.deepEqual(runAt(nextMonday, '08:15'), [{ week_start: thisMonday, done: '1' }]);
  assert.deepEqual(
    sql(
      `select count(*)::integer as n from public.feed_events
       where circle_id = '${timed.id}' and kind = 'weekly_recap'`,
    ),
    [{ n: 1 }],
  );
});

test('a week in which nobody planned anything is recorded without a post', async () => {
  const quiet = await ok(ana.client.rpc('create_circle', { p_name: 'Quiet' }));
  longStanding(quiet);
  assert.deepEqual(sql(`select private.post_recap('${quiet.id}', '${W}') as posted`), [
    { posted: false },
  ]);
  const [recap] = await ok(
    ana.client.from('weekly_recaps').select('data').eq('circle_id', quiet.id),
  );
  assert.deepEqual(recap.data.standings, [row(ana, 0, 0, 0, null)]);
  assert.deepEqual(
    await ok(ana.client.from('feed_events').select('id').eq('circle_id', quiet.id)),
    [],
  );
});
