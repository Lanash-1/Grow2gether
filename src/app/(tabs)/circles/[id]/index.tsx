import { Link, useLocalSearchParams } from 'expo-router';
import { Ellipsis, MessageCircle, Settings, UserPlus } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Character } from '@/characters/character';
import type { CharacterKind } from '@/characters/types';
import { ActionSheet } from '@/components/ui/action-sheet';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CountBadge } from '@/components/ui/count-badge';
import { Dialog } from '@/components/ui/dialog';
import { IconButton } from '@/components/ui/icon-button';
import { Pill } from '@/components/ui/pill';
import { Screen } from '@/components/ui/screen';
import { TabStrip } from '@/components/ui/tab-strip';
import { useUserId } from '@/features/auth/session';
import { ChallengeList } from '@/features/challenges/challenge-list';
import { useChatUnread } from '@/features/chat/api';
import {
  useCircle,
  useRemoveMember,
  useTransferOwnership,
  type CircleMember,
} from '@/features/circles/api';
import { CircleBadge } from '@/features/circles/circle-badge';
import { CircleBoard } from '@/features/circles/circle-board';
import { CircleUnavailable } from '@/features/circles/circle-unavailable';
import { CircleFeed } from '@/features/feed/circle-feed';
import { useSharedHabits } from '@/features/habits/api';
import { useToday } from '@/features/habits/use-today';
import { Leaderboard, type BoardWeek } from '@/features/leaderboard/leaderboard';
import { deviceTimezone } from '@/features/profile/api';
import { levelForXp } from '@/features/profile/levels';
import { messageOf } from '@/lib/errors';
import { space, type AccentName } from '@/theme/tokens';
import { useIsRoomy, useTheme } from '@/theme/use-theme';

const MAX_MEMBERS = 12;

type Pending = { action: 'remove' | 'transfer'; member: CircleMember };

const VIEWS = [
  { value: 'board', label: 'Today' },
  { value: 'feed', label: 'Feed' },
  { value: 'ranks', label: 'Ranks' },
  { value: 'challenges', label: 'Challenges' },
  { value: 'members', label: 'Members' },
] as const;

type CircleView = (typeof VIEWS)[number]['value'];

/** On a roomy window the feed has a column of its own, so it is not a tab. */
const VIEWS_BESIDE_FEED = VIEWS.filter((view) => view.value !== 'feed');

/** The view a link asks for, such as `view=feed` from a notification about a post. */
function viewNamed(name: string | undefined): CircleView | undefined {
  return VIEWS.find((view) => view.value === name)?.value;
}

export default function CircleScreen() {
  const theme = useTheme();
  // `view=feed` opens on the feed: where a notification about a post leads.
  // `view=ranks&week=last` opens on last week's board, from the weekly recap.
  const params = useLocalSearchParams<{ id: string; view?: string; week?: string }>();
  const { id } = params;
  const opening = viewNamed(params.view);
  const openingWeek: BoardWeek = params.week === 'last' ? 'last' : 'this';
  const userId = useUserId();
  const { circle, isPending } = useCircle(id);

  const removeMember = useRemoveMember();
  const transferOwnership = useTransferOwnership();
  const shared = useSharedHabits(useToday(deviceTimezone()));
  const { data: unreadByCircle } = useChatUnread();
  const [view, setView] = useState<CircleView>(opening ?? 'board');
  const [week, setWeek] = useState<BoardWeek>(openingWeek);
  // A link can name a view while the screen is already open.
  const asking = `${opening}/${openingWeek}`;
  const [followed, setFollowed] = useState(asking);
  if (asking !== followed) {
    setFollowed(asking);
    if (opening) setView(opening);
    if (opening === 'ranks') setWeek(openingWeek);
  }
  const [menuFor, setMenuFor] = useState<CircleMember | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const roomy = useIsRoomy();

  if (isPending) return <Screen title="" back="/circles" />;
  if (!circle) return <CircleUnavailable />;

  const isOwner = circle.owner_id === userId;
  const count = circle.members.length;
  const unread = unreadByCircle?.[circle.id] ?? 0;
  const mutation = pending?.action === 'remove' ? removeMember : transferOwnership;
  // With the feed always in view, a link to it lands on the circle's day.
  const shown: CircleView = roomy && view === 'feed' ? 'board' : view;
  const feed = (
    <CircleFeed
      circle={circle}
      userId={userId}
      onOpenRecap={() => {
        setWeek('last');
        setView('ranks');
      }}
    />
  );

  function confirm() {
    if (!pending || !circle) return;
    mutation.mutate(
      { circleId: circle.id, userId: pending.member.user_id },
      { onSuccess: () => setPending(null) },
    );
  }

  function ask(action: Pending['action']) {
    if (!menuFor) return;
    removeMember.reset();
    transferOwnership.reset();
    setPending({ action, member: menuFor });
    setMenuFor(null);
  }

  return (
    <Screen
      title={circle.name}
      subtitle={`${count} of ${MAX_MEMBERS} members`}
      back="/circles"
      leading={<CircleBadge emoji={circle.emoji} color={circle.color} size={60} />}
      action={
        <View style={styles.headerActions}>
          <View>
            <Link href={{ pathname: '/circles/[id]/chat', params: { id: circle.id } }} asChild>
              <IconButton
                label={unread > 0 ? `Chat, ${unread} unread` : 'Chat'}
                icon={<MessageCircle size={22} color={theme.text} strokeWidth={2.5} />}
              />
            </Link>
            <CountBadge count={unread} />
          </View>
          <Link href={`/circles/${circle.id}/settings`} asChild>
            <IconButton
              label="Circle settings"
              icon={<Settings size={22} color={theme.text} strokeWidth={2.5} />}
            />
          </Link>
        </View>
      }
      aside={
        roomy ? (
          <View style={styles.feed}>
            <AppText variant="label" soft accessibilityRole="header">
              FEED
            </AppText>
            {feed}
          </View>
        ) : undefined
      }>
      {count < MAX_MEMBERS ? (
        <Card tone="sun">
          <View style={styles.invite}>
            <View style={styles.inviteText}>
              <AppText variant="heading" color={theme.onAccent}>
                {count === 1 ? 'It is just you so far' : 'Room for more'}
              </AppText>
              <AppText variant="body" color={theme.onAccent}>
                Share the invite link, code or QR code.
              </AppText>
            </View>
            <Link href={`/circles/${circle.id}/invite`} asChild>
              <Button
                label="Invite"
                tone="plain"
                icon={<UserPlus size={20} color={theme.text} strokeWidth={2.5} />}
              />
            </Link>
          </View>
        </Card>
      ) : null}

      <TabStrip
        value={shown}
        onChange={setView}
        tone="sky"
        options={roomy ? VIEWS_BESIDE_FEED : VIEWS}
      />

      {shown === 'board' ? (
        shared.isLoadingError ? (
          <Card>
            <View style={styles.problem}>
              <AppText variant="body" soft center>
                {messageOf(shared.error, 'Could not load what the circle is sharing.')}
              </AppText>
              <Button label="Try again" tone="plain" center onPress={() => shared.refetch()} />
            </View>
          </Card>
        ) : shared.data ? (
          <CircleBoard circle={circle} habits={shared.data} userId={userId} />
        ) : null
      ) : shown === 'feed' ? (
        feed
      ) : shown === 'ranks' ? (
        <Leaderboard circle={circle} userId={userId} week={week} onWeekChange={setWeek} />
      ) : shown === 'challenges' ? (
        <ChallengeList circle={circle} habits={shared.data ?? []} userId={userId} />
      ) : (
        <Card>
          <View style={styles.members}>
            {circle.members.map((member) => {
              const level = levelForXp(member.profile.xp);
              const isMe = member.user_id === userId;
              return (
                <View key={member.user_id} style={styles.member}>
                  <View style={styles.memberLink}>
                    <Link
                      href={{
                        pathname: '/circles/[id]/people/[userId]',
                        params: { id: circle.id, userId: member.user_id },
                      }}
                      asChild>
                      {/* The layout sits on an inner view: a link replaces its child's own style. */}
                      <Pressable
                        accessibilityRole="link"
                        accessibilityLabel={`${member.profile.display_name}, level ${level.level} ${level.title}. Opens their profile.`}>
                        {({ pressed }) => (
                          <View style={[styles.member, { opacity: pressed ? 0.6 : 1 }]}>
                            <Character
                              kind={member.profile.character_kind as CharacterKind}
                              color={member.profile.character_color as AccentName}
                              size={52}
                              animated={false}
                            />
                            <View style={styles.memberText}>
                              <View style={styles.memberName}>
                                <AppText variant="bodyBold" numberOfLines={1} style={styles.shrink}>
                                  {member.profile.display_name}
                                </AppText>
                                {member.user_id === circle.owner_id ? (
                                  <Pill label="Owner" tone="sun" />
                                ) : null}
                                {isMe ? <Pill label="You" /> : null}
                              </View>
                              <AppText variant="small" soft numberOfLines={1}>
                                {member.profile.character_name} · Level {level.level} {level.title}
                              </AppText>
                            </View>
                          </View>
                        )}
                      </Pressable>
                    </Link>
                  </View>
                  {isOwner && !isMe ? (
                    <IconButton
                      label={`Options for ${member.profile.display_name}`}
                      icon={<Ellipsis size={22} color={theme.text} strokeWidth={2.5} />}
                      onPress={() => setMenuFor(member)}
                    />
                  ) : null}
                </View>
              );
            })}
          </View>
        </Card>
      )}

      <ActionSheet
        visible={!!menuFor}
        title={menuFor?.profile.display_name ?? ''}
        onClose={() => setMenuFor(null)}
        actions={[
          { label: 'Make owner', onPress: () => ask('transfer') },
          { label: 'Remove from circle', tone: 'coral', onPress: () => ask('remove') },
        ]}
      />
      <Dialog
        visible={!!pending}
        title={
          pending?.action === 'remove'
            ? `Remove ${pending.member.profile.display_name}?`
            : `Make ${pending?.member.profile.display_name} the owner?`
        }
        body={
          pending?.action === 'remove'
            ? 'They lose access to this circle, and what they shared here disappears from it. They can rejoin with a new invite.'
            : 'They will be able to rename the circle, remove members and delete it. You stay in the circle as a member.'
        }
        confirmLabel={pending?.action === 'remove' ? 'Remove' : 'Make owner'}
        tone={pending?.action === 'remove' ? 'coral' : 'leaf'}
        busy={mutation.isPending}
        error={mutation.isError ? messageOf(mutation.error) : null}
        onConfirm={confirm}
        onCancel={() => setPending(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerActions: {
    flexDirection: 'row',
    gap: space.sm,
  },
  feed: {
    gap: space.sm,
  },
  invite: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.lg,
  },
  inviteText: {
    flex: 1,
    minWidth: 180,
    gap: space.xs,
  },
  problem: {
    gap: space.md,
  },
  members: {
    gap: space.lg,
  },
  member: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  memberLink: {
    flex: 1,
  },
  memberText: {
    flex: 1,
    gap: 2,
  },
  memberName: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  shrink: {
    flexShrink: 1,
  },
});
