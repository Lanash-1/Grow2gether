import { Link } from 'expo-router';
import { Flame, HeartHandshake, Megaphone, TrendingUp, Trophy } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Character } from '@/characters/character';
import type { CharacterKind } from '@/characters/types';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Pill } from '@/components/ui/pill';
import { ProgressBar } from '@/components/ui/progress-bar';
import { Segmented } from '@/components/ui/segmented';
import type { CircleWithMembers, MemberProfile } from '@/features/circles/api';
import { addDays } from '@/lib/dates';
import { messageOf } from '@/lib/errors';
import { accents, border, palette, radius, space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import { useLastRecap, useLeaderboard } from './api';
import {
  describeStanding,
  highlights,
  ordinal,
  percentOf,
  RANK_MINIMUM,
  split,
  weekLabel,
  type Highlight,
  type Standing,
} from './standings';

export type BoardWeek = 'this' | 'last';

const WEEKS = [
  { value: 'this', label: 'This week' },
  { value: 'last', label: 'Last week' },
] as const;

const MEDALS = ['🥇', '🥈', '🥉'];

export type LeaderboardProps = {
  circle: CircleWithMembers;
  userId: string | undefined;
  week: BoardWeek;
  onWeekChange: (week: BoardWeek) => void;
};

/**
 * How a circle's members are doing against what they planned: the running
 * week as it stands, or last week as it was frozen in the recap.
 */
export function Leaderboard({ circle, userId, week, onWeekChange }: LeaderboardProps) {
  const theme = useTheme();
  const live = useLeaderboard(circle.id);
  const recap = useLastRecap(circle.id, live.data?.weekStart);
  const profiles = new Map(circle.members.map((member) => [member.user_id, member.profile]));

  const picker = <Segmented value={week} onChange={onWeekChange} tone="sky" options={WEEKS} />;

  if (live.isLoadingError || (week === 'last' && recap.isLoadingError)) {
    const failed = live.isLoadingError ? live : recap;
    return (
      <>
        {picker}
        <Card>
          <View style={styles.problem}>
            <AppText variant="body" soft center>
              {messageOf(failed.error, 'Could not load the board.')}
            </AppText>
            <Button label="Try again" tone="plain" center onPress={() => failed.refetch()} />
          </View>
        </Card>
      </>
    );
  }
  if (!live.data || (week === 'last' && recap.isPending)) return picker;

  const weekStart = week === 'this' ? live.data.weekStart : addDays(live.data.weekStart, -7);
  const standings = week === 'this' ? live.data.standings : recap.data?.standings;

  if (!standings) {
    return (
      <>
        {picker}
        <EmptyState
          tone="sun"
          icon={<Trophy size={30} color={theme.onAccent} strokeWidth={2.5} />}
          title="No recap for last week"
          body="A week is wrapped up on Monday at 08:00, once the circle has been through one together."
        />
      </>
    );
  }

  const { ranked, unranked } = split(standings.filter((s) => profiles.has(s.user_id)));
  const lines = week === 'last' && recap.data
    ? highlights(recap.data, (id) => profiles.get(id)?.display_name)
    : [];
  const planned = standings.some((s) => s.scheduled > 0);

  return (
    <>
      {picker}
      <Card>
        <View style={styles.board}>
          <View style={styles.heading}>
            <AppText variant="heading">{weekLabel(weekStart)}</AppText>
            <AppText variant="small" soft>
              {week === 'this'
                ? 'The share of planned check-ins done so far, on habits shared with this circle. Today counts once it is done.'
                : 'How the week ended, on habits shared with this circle.'}
            </AppText>
          </View>

          {ranked.map((standing) => (
            <Row
              key={standing.user_id}
              standing={standing}
              profile={profiles.get(standing.user_id)!}
              circleId={circle.id}
              isMe={standing.user_id === userId}
            />
          ))}

          {unranked.length > 0 ? (
            <>
              <View style={[styles.rule, { backgroundColor: theme.outline }]} />
              <AppText variant="small" soft>
                {planned
                  ? `Not ranked: under ${RANK_MINIMUM} planned check-ins ${week === 'this' ? 'so far' : 'in the week'}.`
                  : 'Nobody has anything planned yet. Share a habit with this circle to get on the board.'}
              </AppText>
              {unranked.map((standing) => (
                <Row
                  key={standing.user_id}
                  standing={standing}
                  profile={profiles.get(standing.user_id)!}
                  circleId={circle.id}
                  isMe={standing.user_id === userId}
                />
              ))}
            </>
          ) : null}
        </View>
      </Card>

      {lines.length > 0 ? (
        <Card>
          <View style={styles.highlights}>
            <AppText variant="heading">Highlights</AppText>
            {lines.map((line) => (
              <HighlightLine key={line.kind} line={line} />
            ))}
          </View>
        </Card>
      ) : null}
    </>
  );
}

type RowProps = {
  standing: Standing;
  profile: MemberProfile;
  circleId: string;
  isMe: boolean;
};

function Row({ standing, profile, circleId, isMe }: RowProps) {
  const theme = useTheme();
  const percent = percentOf(standing);
  const detail = describeStanding(standing);
  const tone = (profile.character_color in accents ? profile.character_color : 'leaf') as AccentName;
  const place =
    standing.rank === null ? 'Not ranked' : `${ordinal(standing.rank)} with ${percent} percent`;

  const content = (pressed: boolean) => (
    <View style={[styles.row, { opacity: pressed ? 0.6 : 1 }]}>
      <View style={styles.place}>
        {standing.rank === null ? (
          <AppText variant="label" soft>
            –
          </AppText>
        ) : standing.rank <= MEDALS.length ? (
          <Text style={styles.medal} allowFontScaling={false}>
            {MEDALS[standing.rank - 1]}
          </Text>
        ) : (
          <View style={[styles.number, { borderColor: theme.outline, backgroundColor: theme.surfaceAlt }]}>
            <AppText variant="label">{standing.rank}</AppText>
          </View>
        )}
      </View>
      <Character
        kind={profile.character_kind as CharacterKind}
        color={profile.character_color as AccentName}
        size={44}
        animated={false}
      />
      <View style={styles.rowText}>
        <View style={styles.name}>
          <AppText variant="bodyBold" numberOfLines={1} style={styles.shrink}>
            {profile.display_name}
          </AppText>
          {isMe ? <Pill label="You" /> : null}
        </View>
        <AppText variant="small" soft numberOfLines={1}>
          {detail}
        </AppText>
        {standing.rank !== null ? (
          <ProgressBar progress={percent / 100} tone={tone} label={`${percent} percent`} />
        ) : null}
      </View>
      {standing.rank !== null ? (
        <AppText variant="heading" style={styles.percent}>
          {percent}%
        </AppText>
      ) : null}
    </View>
  );

  const label = `${profile.display_name}. ${place}. ${detail}`;
  if (isMe) {
    return (
      <View accessible accessibilityLabel={label}>
        {content(false)}
      </View>
    );
  }
  return (
    <Link
      href={{ pathname: '/circles/[id]/people/[userId]', params: { id: circleId, userId: profile.id } }}
      asChild>
      {/* The layout sits on an inner view: a link replaces its child's own style. */}
      <Pressable accessibilityRole="link" accessibilityLabel={label}>
        {({ pressed }) => content(pressed)}
      </Pressable>
    </Link>
  );
}

const ICONS: Record<Highlight['kind'], (color: string) => ReactNode> = {
  streak: (color) => <Flame size={20} color={color} fill={palette.coral} strokeWidth={2.5} />,
  improved: (color) => <TrendingUp size={20} color={color} strokeWidth={2.5} />,
  supportive: (color) => <HeartHandshake size={20} color={color} strokeWidth={2.5} />,
  push: (color) => <Megaphone size={20} color={color} strokeWidth={2.5} />,
};

const TONES: Record<Highlight['kind'], AccentName> = {
  streak: 'sun',
  improved: 'leaf',
  supportive: 'pink',
  push: 'sky',
};

/** One line of a recap's highlights: an icon, what it is for, and who. */
export function HighlightLine({ line }: { line: Highlight }) {
  const theme = useTheme();
  return (
    <View style={styles.highlight}>
      <View
        style={[
          styles.icon,
          { backgroundColor: accents[TONES[line.kind]].face, borderColor: theme.outline },
        ]}>
        {ICONS[line.kind](theme.onAccent)}
      </View>
      <View style={styles.rowText}>
        <AppText variant="small" soft>
          {line.title}
        </AppText>
        <AppText variant="bodyBold">{line.detail}</AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  problem: {
    gap: space.md,
  },
  board: {
    gap: space.lg,
  },
  heading: {
    gap: space.xs,
  },
  rule: {
    height: border.width,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  place: {
    width: 34,
    alignItems: 'center',
  },
  medal: {
    fontSize: 28,
    lineHeight: 34,
  },
  number: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: border.width,
  },
  rowText: {
    flex: 1,
    gap: 4,
  },
  name: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  shrink: {
    flexShrink: 1,
  },
  percent: {
    minWidth: 58,
    textAlign: 'right',
  },
  highlights: {
    gap: space.lg,
  },
  highlight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  icon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: border.width,
  },
});
