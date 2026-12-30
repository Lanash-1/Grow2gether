import { Link } from 'expo-router';
import { Flame, MessageCircle, Send, SmilePlus, Sparkles, Trash2, Trophy } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Character } from '@/characters/character';
import type { CharacterKind } from '@/characters/types';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { IconButton } from '@/components/ui/icon-button';
import { ProgressBar } from '@/components/ui/progress-bar';
import { describeTerms } from '@/features/challenges/board';
import type { CircleWithMembers, MemberProfile } from '@/features/circles/api';
import { CircleBadge } from '@/features/circles/circle-badge';
import { goalFraction, goalProgressLabel } from '@/features/goals/progress';
import { formatAmount } from '@/features/habits/schedule';
import { StoredPhoto } from '@/features/habits/stored-photo';
import { HighlightLine } from '@/features/leaderboard/leaderboard';
import { highlights, parseRecap, percentOf, split, weekLabel } from '@/features/leaderboard/standings';
import { deviceTimezone } from '@/features/profile/api';
import { LEVELS } from '@/features/profile/levels';
import { messageOf } from '@/lib/errors';
import { timeAgo } from '@/lib/time-ago';
import { useNow } from '@/lib/use-now';
import { accents, border, fonts, palette, radius, space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import {
  REACTIONS,
  useAddComment,
  useDeleteComment,
  useFeed,
  useToggleReaction,
  type FeedComment,
  type FeedEvent,
  type ReactionEmoji,
} from './api';

/** Comments shown before the rest are folded away. */
const COMMENTS_SHOWN = 2;

const MEDALS = ['🥇', '🥈', '🥉'];

export type CircleFeedProps = {
  circle: CircleWithMembers;
  userId: string | undefined;
  /** Opens last week's board, from a recap post. */
  onOpenRecap: () => void;
};

/** What a circle's members have been up to, newest first, with reactions and comments. */
export function CircleFeed({ circle, userId, onOpenRecap }: CircleFeedProps) {
  const theme = useTheme();
  const feed = useFeed(circle.id);
  const now = useNow();
  const events = feed.data?.pages.flat() ?? [];
  const profiles = new Map(circle.members.map((member) => [member.user_id, member.profile]));

  if (feed.isPending) return null;
  if (feed.isError) {
    return (
      <Card>
        <View style={styles.problem}>
          <AppText variant="body" soft center>
            {messageOf(feed.error, 'Could not load the feed.')}
          </AppText>
          <Button label="Try again" tone="plain" center onPress={() => feed.refetch()} />
        </View>
      </Card>
    );
  }
  if (events.length === 0) {
    return (
      <EmptyState
        tone="sky"
        icon={<MessageCircle size={30} color={theme.onAccent} strokeWidth={2.5} />}
        title="Nothing here yet"
        body="Check-ins on habits shared with this circle, streak milestones and new members show up here."
      />
    );
  }

  return (
    <View style={styles.feed}>
      {events.map((event) => (
        <EventCard
          key={event.id}
          event={event}
          actor={event.actor_id ? profiles.get(event.actor_id) : undefined}
          profiles={profiles}
          circle={circle}
          userId={userId}
          now={now}
          onOpenRecap={onOpenRecap}
        />
      ))}
      {feed.hasNextPage ? (
        <Button
          label={feed.isFetchingNextPage ? 'Loading...' : 'Show earlier'}
          tone="plain"
          center
          disabled={feed.isFetchingNextPage}
          onPress={() => feed.fetchNextPage()}
        />
      ) : null}
    </View>
  );
}

type EventCardProps = {
  event: FeedEvent;
  actor: MemberProfile | undefined;
  profiles: Map<string, MemberProfile>;
  circle: CircleWithMembers;
  userId: string | undefined;
  now: Date;
  onOpenRecap: () => void;
};

function EventCard({ event, actor, profiles, circle, userId, now, onOpenRecap }: EventCardProps) {
  const theme = useTheme();
  const toggleReaction = useToggleReaction(circle.id, userId);
  const addComment = useAddComment(circle.id);
  const deleteComment = useDeleteComment(circle.id);

  const [picking, setPicking] = useState(false);
  // The reaction whose givers are listed, after a long press on it.
  const [whoFor, setWhoFor] = useState<ReactionEmoji | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [draft, setDraft] = useState('');
  // The comment the person is being asked to confirm removing.
  const [removing, setRemoving] = useState<FeedComment | null>(null);

  const name = actor?.display_name ?? 'Someone';
  const { habit, checkin, goal, challenge } = event;
  const update = event.goal_update;
  const streak =
    typeof event.data === 'object' && event.data !== null && 'streak' in event.data
      ? Number(event.data.streak)
      : 0;

  const mine = event.actor_id === userId;
  const milestone = event.kind === 'streak_milestone';
  const unit = habit?.schedule_type === 'weekly' ? 'week' : 'day';

  const achieved = event.kind === 'goal_achieved';
  // A recap is the circle's own post: the week's podium and its highlights.
  const recap = event.kind === 'weekly_recap' && event.recap ? parseRecap(event.recap.data) : null;
  const podium = recap
    ? split(recap.standings.filter((s) => profiles.has(s.user_id))).ranked.slice(0, MEDALS.length)
    : [];
  const level =
    event.kind === 'level_up' && typeof event.data === 'object' && event.data !== null && 'level' in event.data
      ? Number(event.data.level)
      : 0;
  const levelTitle = LEVELS[level - 1]?.title;

  let action: string;
  if (event.kind === 'checkin') action = ' checked in';
  else if (milestone) action = ' hit a milestone';
  else if (event.kind === 'streak_ended') action = `'s ${streak}-${unit} streak ended`;
  else if (achieved) action = ' achieved a goal 🎉';
  else if (event.kind === 'goal_progress') {
    action = update?.milestone ? ' ticked off a milestone' : ' made progress on a goal';
  } else if (event.kind === 'challenge_created') action = ' started a challenge 🏁';
  else if (event.kind === 'challenge_joined') action = ' joined a challenge';
  else if (event.kind === 'level_up') action = ' reached a new level 🌟';
  else action = ' joined the circle 👋';

  // Where the goal stood at this event, not where it stands now.
  const steps =
    typeof event.data === 'object' && event.data !== null && 'total' in event.data
      ? { done: Number(event.data.done), total: Number(event.data.total) }
      : null;
  const marks = steps
    ? Array.from({ length: steps.total }, (_, i) => ({
        completed_at: i < steps.done ? event.created_at : null,
      }))
    : [];
  const standing = goal && {
    ...goal,
    // The number this update reported. An achievement with no update behind
    // it came from moving the target, so it stands at the target.
    current_value: update?.value ?? (achieved ? goal.target_value : goal.current_value),
  };
  const goalLabel = standing ? goalProgressLabel(standing, marks) : '';

  let detail: string;
  if (milestone) {
    detail = `${habit?.emoji} ${habit?.title}`;
  } else if (event.kind === 'streak_ended') {
    detail = mine ? 'A fresh start is one check-in away' : 'Send a cheer to get them going again';
  } else {
    detail = [
      habit?.kind === 'count' && checkin
        ? `${formatAmount(checkin.value)}${habit.unit ? ` ${habit.unit}` : ''}`
        : 'Done',
      checkin?.backfilled ? 'added late' : null,
    ]
      .filter(Boolean)
      .join(' · ');
  }

  // Reactions in the order of the palette, each with who gave it.
  const tallies = REACTIONS.map((emoji) => {
    const given = event.reactions.filter((r) => r.emoji === emoji);
    return {
      emoji,
      count: given.length,
      mine: given.some((r) => r.user_id === userId),
      names: given
        .map((r) =>
          r.user_id === userId ? 'You' : (profiles.get(r.user_id)?.display_name ?? 'Someone'),
        )
        .join(', '),
    };
  }).filter((tally) => tally.count > 0);
  const shown = tallies.find((tally) => tally.emoji === whoFor);

  const comments = showAll ? event.comments : event.comments.slice(-COMMENTS_SHOWN);
  const hidden = event.comments.length - comments.length;
  const failure = toggleReaction.error ?? addComment.error;

  function react(emoji: ReactionEmoji) {
    setPicking(false);
    toggleReaction.mutate({ eventId: event.id, emoji });
  }

  function send() {
    const body = draft.trim();
    if (!body || addComment.isPending) return;
    addComment.mutate({ eventId: event.id, body }, { onSuccess: () => setDraft('') });
  }

  return (
    <Card>
      <View style={styles.event}>
        <View style={styles.header}>
          {recap ? (
            <CircleBadge emoji={circle.emoji} color={circle.color} size={44} />
          ) : (
            <Character
              kind={(actor?.character_kind ?? 'sprout') as CharacterKind}
              color={(actor?.character_color ?? 'leaf') as AccentName}
              size={44}
              animated={false}
            />
          )}
          <View style={styles.headerText}>
            {recap && event.recap ? (
              <AppText variant="body">
                <AppText variant="bodyBold">Weekly recap</AppText>
                {` · ${weekLabel(event.recap.week_start)}`}
              </AppText>
            ) : (
              <AppText variant="body">
                <AppText variant="bodyBold">{name}</AppText>
                {action}
              </AppText>
            )}
            <AppText variant="small" soft>
              {timeAgo(event.created_at, now, deviceTimezone())}
            </AppText>
          </View>
        </View>

        {habit ? (
          <Link href={`/circles/${circle.id}/habits/${habit.id}`} asChild>
            <Pressable accessibilityRole="link" accessibilityLabel={`Open ${habit.title}`}>
              {({ pressed }) => (
                <View
                  style={[
                    styles.subject,
                    {
                      opacity: pressed ? 0.7 : 1,
                      borderColor: theme.outline,
                      backgroundColor: milestone ? palette.sun : theme.surfaceAlt,
                    },
                  ]}>
                  {milestone ? (
                    <Flame
                      size={22}
                      color={theme.onAccent}
                      fill={palette.coral}
                      strokeWidth={2.5}
                    />
                  ) : (
                    <Text style={styles.emoji} allowFontScaling={false}>
                      {habit.emoji}
                    </Text>
                  )}
                  <View style={styles.subjectText}>
                    <AppText
                      variant="bodyBold"
                      numberOfLines={2}
                      color={milestone ? theme.onAccent : undefined}>
                      {milestone ? `${streak} ${unit}s in a row` : habit.title}
                    </AppText>
                    <AppText
                      variant="small"
                      soft={!milestone}
                      color={milestone ? theme.onAccent : undefined}
                      numberOfLines={1}>
                      {detail}
                    </AppText>
                  </View>
                </View>
              )}
            </Pressable>
          </Link>
        ) : null}

        {goal && standing ? (
          <View
            style={[
              styles.subject,
              styles.goal,
              {
                borderColor: theme.outline,
                backgroundColor: achieved ? palette.sun : theme.surfaceAlt,
              },
            ]}>
            <View style={styles.goalHeader}>
              {achieved ? (
                <Trophy size={22} color={theme.onAccent} strokeWidth={2.5} />
              ) : (
                <Text style={styles.emoji} allowFontScaling={false}>
                  {goal.emoji}
                </Text>
              )}
              <View style={styles.subjectText}>
                <AppText
                  variant="bodyBold"
                  numberOfLines={2}
                  color={achieved ? theme.onAccent : undefined}>
                  {goal.title}
                </AppText>
                <AppText
                  variant="small"
                  soft={!achieved}
                  color={achieved ? theme.onAccent : undefined}
                  numberOfLines={2}>
                  {update?.milestone ? `✓ ${update.milestone.title} · ${goalLabel}` : goalLabel}
                </AppText>
              </View>
            </View>
            {/* A full bar says nothing the trophy has not already said. */}
            {achieved ? null : (
              <ProgressBar
                progress={goalFraction(standing, marks)}
                tone={(goal.color in accents ? goal.color : 'sun') as AccentName}
                label={goalLabel}
              />
            )}
          </View>
        ) : null}

        {challenge ? (
          <Link
            href={{
              pathname: '/circles/[id]/challenges/[challengeId]',
              params: { id: circle.id, challengeId: challenge.id },
            }}
            asChild>
            <Pressable accessibilityRole="link" accessibilityLabel={`Open ${challenge.title}`}>
              {({ pressed }) => (
                <View
                  style={[
                    styles.subject,
                    {
                      opacity: pressed ? 0.7 : 1,
                      borderColor: theme.outline,
                      backgroundColor: theme.surfaceAlt,
                    },
                  ]}>
                  <Text style={styles.emoji} allowFontScaling={false}>
                    {challenge.emoji}
                  </Text>
                  <View style={styles.subjectText}>
                    <AppText variant="bodyBold" numberOfLines={2}>
                      {challenge.title}
                    </AppText>
                    <AppText variant="small" soft numberOfLines={1}>
                      {describeTerms(challenge)}
                    </AppText>
                  </View>
                </View>
              )}
            </Pressable>
          </Link>
        ) : null}

        {levelTitle ? (
          <View style={[styles.subject, { borderColor: theme.outline, backgroundColor: palette.sun }]}>
            <Sparkles size={22} color={theme.onAccent} strokeWidth={2.5} />
            <View style={styles.subjectText}>
              <AppText variant="bodyBold" color={theme.onAccent}>
                Level {level} · {levelTitle}
              </AppText>
              <AppText variant="small" color={theme.onAccent}>
                {LEVELS[level - 1].minXp} XP earned
              </AppText>
            </View>
          </View>
        ) : null}

        {recap ? (
          <View
            style={[
              styles.subject,
              styles.recap,
              { borderColor: theme.outline, backgroundColor: theme.surfaceAlt },
            ]}>
            {podium.map((standing) => (
              <View
                key={standing.user_id}
                accessible
                accessibilityLabel={`${profiles.get(standing.user_id)?.display_name}, ${percentOf(standing)} percent`}
                style={styles.podium}>
                <Text style={styles.emoji} allowFontScaling={false}>
                  {MEDALS[standing.rank! - 1] ?? '🏅'}
                </Text>
                <AppText variant="bodyBold" numberOfLines={1} style={styles.subjectText}>
                  {profiles.get(standing.user_id)?.display_name}
                </AppText>
                <AppText variant="label">{percentOf(standing)}%</AppText>
              </View>
            ))}
            {podium.length === 0 ? (
              <AppText variant="small" soft>
                Nobody had enough planned to be ranked.
              </AppText>
            ) : null}
            {highlights(recap, (id) => profiles.get(id)?.display_name).map((line) => (
              <HighlightLine key={line.kind} line={line} />
            ))}
            <Button label="See the whole week" tone="plain" center onPress={onOpenRecap} />
          </View>
        ) : null}

        {event.kind === 'checkin' && checkin?.note ? (
          <AppText variant="body">{checkin.note}</AppText>
        ) : null}
        {event.kind === 'checkin' && checkin?.photo_path ? (
          <StoredPhoto path={checkin.photo_path} label={`Photo from ${name}'s check-in`} />
        ) : null}
        {update?.note ? <AppText variant="body">{update.note}</AppText> : null}
        {update?.photo_path ? (
          <StoredPhoto path={update.photo_path} label={`Photo from ${name}'s update`} />
        ) : null}

        <View style={styles.reactions}>
          {tallies.map((tally) => (
            <Pressable
              key={tally.emoji}
              accessibilityRole="button"
              accessibilityState={{ selected: tally.mine }}
              accessibilityLabel={`${tally.emoji} from ${tally.names}`}
              accessibilityHint={`${tally.mine ? 'Removes your reaction' : 'Adds your reaction'}. Hold to see who reacted.`}
              onPress={() => react(tally.emoji)}
              onLongPress={() => setWhoFor(whoFor === tally.emoji ? null : tally.emoji)}
              hitSlop={4}
              style={[
                styles.reaction,
                {
                  borderColor: theme.outline,
                  backgroundColor: tally.mine ? palette.sky : theme.surface,
                },
              ]}>
              <Text style={styles.reactionEmoji} allowFontScaling={false}>
                {tally.emoji}
              </Text>
              <AppText variant="label" color={tally.mine ? theme.onAccent : undefined}>
                {tally.count}
              </AppText>
            </Pressable>
          ))}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add a reaction"
            accessibilityState={{ expanded: picking }}
            onPress={() => setPicking(!picking)}
            hitSlop={4}
            style={[
              styles.reaction,
              { borderColor: theme.outline, backgroundColor: theme.surface },
            ]}>
            <SmilePlus size={18} color={theme.text} strokeWidth={2.5} />
            {tallies.length === 0 ? <AppText variant="label">React</AppText> : null}
          </Pressable>
        </View>

        {shown ? (
          <AppText variant="small" soft>
            {shown.emoji} {shown.names}
          </AppText>
        ) : null}

        {picking ? (
          <View
            style={[
              styles.palette,
              { borderColor: theme.outline, backgroundColor: theme.surfaceAlt },
            ]}>
            {REACTIONS.map((emoji) => (
              <Pressable
                key={emoji}
                accessibilityRole="button"
                accessibilityLabel={`React with ${emoji}`}
                onPress={() => react(emoji)}
                style={styles.paletteItem}>
                <Text style={styles.paletteEmoji} allowFontScaling={false}>
                  {emoji}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {event.comments.length > 0 ? (
          <View style={styles.comments}>
            {hidden > 0 ? (
              <Pressable accessibilityRole="button" onPress={() => setShowAll(true)} hitSlop={8}>
                <AppText variant="label" soft>
                  View all {event.comments.length} comments
                </AppText>
              </Pressable>
            ) : null}
            {comments.map((comment) => (
              <CommentLine
                key={comment.id}
                comment={comment}
                author={profiles.get(comment.user_id)}
                removable={comment.user_id === userId || circle.owner_id === userId}
                onRemove={() => {
                  deleteComment.reset();
                  setRemoving(comment);
                }}
              />
            ))}
          </View>
        ) : null}

        <View style={styles.compose}>
          <TextInput
            accessibilityLabel={`Comment on ${name}'s post`}
            value={draft}
            onChangeText={setDraft}
            placeholder="Add a comment"
            placeholderTextColor={theme.textSoft}
            maxLength={500}
            returnKeyType="send"
            submitBehavior="submit"
            onSubmitEditing={send}
            style={[
              styles.input,
              {
                color: theme.text,
                backgroundColor: theme.surface,
                borderColor: theme.outline,
              },
            ]}
          />
          <IconButton
            label="Send comment"
            icon={<Send size={18} color={theme.text} strokeWidth={2.5} />}
            disabled={!draft.trim() || addComment.isPending}
            onPress={send}
          />
        </View>

        {failure ? (
          <AppText variant="small" color={palette.coralDeep} accessibilityRole="alert">
            {messageOf(failure, 'That did not go through. Check your connection and try again.')}
          </AppText>
        ) : null}
      </View>

      <Dialog
        visible={removing !== null}
        title="Remove this comment?"
        body={
          removing?.user_id === userId
            ? 'It will be removed for everyone in the circle.'
            : `${profiles.get(removing?.user_id ?? '')?.display_name ?? 'Someone'} wrote it. It will be removed for everyone in the circle.`
        }
        confirmLabel={deleteComment.isPending ? 'Removing...' : 'Remove'}
        tone="coral"
        busy={deleteComment.isPending}
        error={
          deleteComment.isError
            ? messageOf(deleteComment.error, 'Could not remove the comment.')
            : null
        }
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (removing) {
            deleteComment.mutate(removing.id, { onSuccess: () => setRemoving(null) });
          }
        }}
      />
    </Card>
  );
}

function CommentLine({
  comment,
  author,
  removable,
  onRemove,
}: {
  comment: FeedComment;
  author: MemberProfile | undefined;
  removable: boolean;
  onRemove: () => void;
}) {
  const theme = useTheme();
  const name = author?.display_name ?? 'Someone';
  return (
    <View style={styles.comment}>
      <AppText variant="body" style={styles.commentText}>
        <AppText variant="bodyBold">{name}</AppText> {comment.body}
      </AppText>
      {removable ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove ${name}'s comment`}
          onPress={onRemove}
          hitSlop={10}
          style={styles.remove}>
          <Trash2 size={16} color={theme.textSoft} strokeWidth={2.5} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  problem: {
    gap: space.md,
  },
  feed: {
    gap: space.md,
  },
  event: {
    gap: space.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  subject: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: border.width,
  },
  subjectText: {
    flex: 1,
  },
  emoji: {
    fontSize: 22,
    lineHeight: 30,
  },
  goal: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  recap: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  podium: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  goalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  reactions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  reaction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: 36,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: border.width,
  },
  reactionEmoji: {
    fontSize: 16,
    lineHeight: 22,
  },
  palette: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    padding: space.xs,
    borderRadius: radius.pill,
    borderWidth: border.width,
  },
  paletteItem: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paletteEmoji: {
    fontSize: 24,
    lineHeight: 32,
  },
  comments: {
    gap: space.sm,
  },
  comment: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
  },
  commentText: {
    flex: 1,
  },
  remove: {
    paddingTop: 4,
  },
  compose: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  input: {
    flex: 1,
    height: 44,
    paddingHorizontal: space.md,
    fontFamily: fonts.body,
    fontSize: 16,
    borderRadius: radius.pill,
    borderWidth: border.width,
  },
});
