import { useEffect } from 'react';

import { useUserId } from '@/features/auth/session';
import { challengesKey } from '@/features/challenges/api';
import { chatKey } from '@/features/chat/api';
import { circlesKey, useCircles } from '@/features/circles/api';
import { feedKey } from '@/features/feed/api';
import { goalsKey } from '@/features/goals/api';
import { habitsKey } from '@/features/habits/api';
import { leaderboardKey } from '@/features/leaderboard/api';
import { inboxKey } from '@/features/notifications/api';
import { profilesKey } from '@/features/profile/api';
import { xpKey } from '@/features/xp/api';
import { queryClient } from '@/lib/query';
import { getSupabase } from '@/lib/supabase';

/**
 * Which cached queries go stale for each kind of change the database
 * announces. A kind with no entry is ignored, so an older app tolerates
 * announcements added later.
 */
function keysFor(kind: string, _circleId: string | null): (readonly unknown[])[] {
  switch (kind) {
    case 'members':
      // Who is in a circle, and the level beside each of them.
      return [circlesKey, leaderboardKey];
    case 'circle':
    case 'circles':
      return [circlesKey];
    case 'habits':
      // Joining or leaving a challenge is a change to a habit, and what is
      // shared with a circle decides its leaderboard.
      return [habitsKey, challengesKey, leaderboardKey];
    case 'checkins':
      // A check-in's note and photo are shown in the feed too, and a
      // challenge's board and a circle's leaderboard are made of check-ins.
      return [habitsKey, feedKey, challengesKey, leaderboardKey];
    case 'challenges':
      return [challengesKey];
    case 'chat':
      return [chatKey];
    case 'goals':
      return [goalsKey];
    case 'feed':
      // The weekly recap arrives as a post.
      return [feedKey, leaderboardKey];
    case 'xp':
      return [profilesKey, xpKey];
    case 'profile':
      // The person changed their name or buddy on another device.
      return [profilesKey];
    case 'people':
      // Someone in the circle changed their name or buddy, which is shown
      // wherever they are.
      return [circlesKey, habitsKey, feedKey, challengesKey, inboxKey];
    case 'inbox':
      return [inboxKey];
    default:
      return [];
  }
}

function listen(topic: string, circleId: string | null) {
  const supabase = getSupabase();
  const channel = supabase
    .channel(topic, { config: { private: true } })
    .on('broadcast', { event: 'changed' }, ({ payload }) => {
      const kind = typeof payload?.kind === 'string' ? payload.kind : '';
      for (const queryKey of keysFor(kind, circleId)) {
        queryClient.invalidateQueries({ queryKey });
      }
    })
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

/**
 * Keeps the screen in step with other people. The database announces changes
 * on a private topic per circle and per person; this listens to the signed-in
 * person's topics and refetches whatever an announcement names.
 */
export function LiveUpdates() {
  const userId = useUserId();
  const { data: circles } = useCircles();
  // A stable string, so the subscriptions are only rebuilt when membership changes.
  const circleIds = (circles ?? [])
    .map((c) => c.id)
    .sort()
    .join(',');

  useEffect(() => {
    let stops: (() => void)[] = [];
    let cancelled = false;

    // Private topics check the person's access token when joining.
    getSupabase()
      .realtime.setAuth()
      .then(() => {
        if (cancelled) return;
        stops = [
          listen(`user:${userId}`, null),
          ...circleIds
            .split(',')
            .filter(Boolean)
            .map((id) => listen(`circle:${id}`, id)),
        ];
      });

    return () => {
      cancelled = true;
      stops.forEach((stop) => stop());
    };
  }, [userId, circleIds]);

  return null;
}
