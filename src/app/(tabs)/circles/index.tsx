import { Link } from 'expo-router';
import { ChevronRight, Users } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { useCircles, type CircleWithMembers } from '@/features/circles/api';
import { CircleBadge } from '@/features/circles/circle-badge';
import { MemberStack } from '@/features/circles/member-stack';
import { messageOf } from '@/lib/errors';
import { space } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export default function CirclesScreen() {
  const theme = useTheme();
  const { data: circles, isPending, isError, error, refetch } = useCircles();

  return (
    <Screen title="Circles" subtitle="The people you grow with.">
      <View style={styles.actions}>
        <Link href="/circles/new" asChild>
          <Button label="New circle" />
        </Link>
        <Link href="/circles/join" asChild>
          <Button label="Join with a code" tone="sky" />
        </Link>
      </View>

      {isPending ? null : isError ? (
        <Card>
          <View style={styles.problem}>
            <AppText variant="body" soft center>
              {messageOf(error, 'Could not load your circles.')}
            </AppText>
            <Button label="Try again" tone="plain" onPress={() => refetch()} />
          </View>
        </Card>
      ) : circles.length === 0 ? (
        <EmptyState
          tone="sky"
          icon={<Users size={30} color={theme.onAccent} strokeWidth={2.5} />}
          title="No circles yet"
          body="Create a circle and invite the people you want to keep up with, or join theirs with a link, a code or a QR scan."
        />
      ) : (
        <View style={styles.list}>
          {circles.map((circle) => (
            <CircleRow key={circle.id} circle={circle} />
          ))}
        </View>
      )}
    </Screen>
  );
}

function CircleRow({ circle }: { circle: CircleWithMembers }) {
  const theme = useTheme();
  const count = circle.members.length;
  return (
    <Link href={`/circles/${circle.id}`} asChild>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${circle.name}, ${count} ${count === 1 ? 'member' : 'members'}`}
        style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
        <Card>
          <View style={styles.row}>
            <CircleBadge emoji={circle.emoji} color={circle.color} />
            <View style={styles.rowText}>
              <AppText variant="heading" numberOfLines={1}>
                {circle.name}
              </AppText>
              <MemberStack members={circle.members} size={34} />
            </View>
            <ChevronRight size={22} color={theme.textSoft} strokeWidth={2.5} />
          </View>
        </Card>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.md,
  },
  list: {
    gap: space.lg,
  },
  problem: {
    alignItems: 'center',
    gap: space.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
  },
  rowText: {
    flex: 1,
    gap: space.sm,
  },
});
