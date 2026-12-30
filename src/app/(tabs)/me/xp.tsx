import { Sparkles } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { useUserId } from '@/features/auth/session';
import { dayLabel } from '@/features/chat/thread';
import { useToday } from '@/features/habits/use-today';
import { deviceTimezone, useMyProfile } from '@/features/profile/api';
import { LevelMeter } from '@/features/profile/level-meter';
import { useXpHistory } from '@/features/xp/api';
import { byDay, describeXp, XP_RULES } from '@/features/xp/history';
import { messageOf } from '@/lib/errors';
import { border, space } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** Where the signed-in person's XP came from, day by day, and how it is earned. */
export default function XpScreen() {
  const theme = useTheme();
  const userId = useUserId();
  const { data: profile } = useMyProfile(userId);
  const history = useXpHistory(userId);
  const today = useToday(profile?.timezone ?? deviceTimezone());
  const days = byDay(history.data ?? []);

  return (
    <Screen title="XP" subtitle="What you have earned, and what for." back="/me">
      {profile ? (
        <Card>
          <LevelMeter xp={profile.xp} />
        </Card>
      ) : null}

      {history.isLoadingError ? (
        <Card>
          <View style={styles.rows}>
            <AppText variant="body" soft center>
              {messageOf(history.error, 'Could not load your XP.')}
            </AppText>
            <Button label="Try again" tone="plain" center onPress={() => history.refetch()} />
          </View>
        </Card>
      ) : history.data && days.length === 0 ? (
        <EmptyState
          tone="sun"
          icon={<Sparkles size={30} color={theme.onAccent} strokeWidth={2.5} />}
          title="No XP yet"
          body="Check in on a habit to earn your first 10."
        />
      ) : (
        days.map((day) => (
          <Card key={day.date}>
            <View style={styles.rows}>
              <View style={styles.row}>
                <AppText variant="heading" style={styles.grow}>
                  {dayLabel(day.date, today)}
                </AppText>
                <AppText variant="label" soft>
                  +{day.total} XP
                </AppText>
              </View>
              {day.entries.map((entry) => (
                <View
                  key={entry.id}
                  accessible
                  accessibilityLabel={`${describeXp(entry.kind)}${entry.label ? `, ${entry.label}` : ''}, ${entry.amount} XP`}
                  style={styles.row}>
                  <View style={styles.grow}>
                    <AppText variant="bodyBold" numberOfLines={1}>
                      {entry.label ?? describeXp(entry.kind)}
                    </AppText>
                    {entry.label ? (
                      <AppText variant="small" soft numberOfLines={1}>
                        {describeXp(entry.kind)}
                      </AppText>
                    ) : null}
                  </View>
                  <AppText variant="label">+{entry.amount}</AppText>
                </View>
              ))}
            </View>
          </Card>
        ))
      )}

      <Card>
        <View style={styles.rows}>
          <AppText variant="heading">How XP is earned</AppText>
          {XP_RULES.map((rule, index) => (
            <View
              key={rule.earnedFor}
              style={[
                styles.row,
                index > 0 && styles.ruled,
                index > 0 && { borderTopColor: theme.surfaceAlt },
              ]}>
              <AppText variant="body" style={styles.grow}>
                {rule.earnedFor}
              </AppText>
              <AppText variant="label">{rule.xp}</AppText>
            </View>
          ))}
          <AppText variant="small" soft>
            XP follows what earned it: undo a check-in and its XP goes too. Streak milestones stay.
          </AppText>
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  rows: {
    gap: space.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  ruled: {
    paddingTop: space.md,
    borderTopWidth: border.width,
  },
  grow: {
    flex: 1,
  },
});
