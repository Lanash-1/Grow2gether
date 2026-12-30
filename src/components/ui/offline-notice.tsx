import { CloudOff } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { useHeldCheckIns } from '@/features/habits/api';
import { useIsOnline } from '@/lib/online';
import { border, radius, space } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import { AppText } from './app-text';

/**
 * Says that there is no connection, and how many check-ins and undos are
 * waiting for one. Shown at the top of every screen while that is so; nothing otherwise.
 */
export function OfflineNotice() {
  const theme = useTheme();
  const online = useIsOnline();
  const held = useHeldCheckIns();

  // Connected, and nothing is stuck on the way.
  if (online && held === 0) return null;

  // A check-in taken back waits like one made, so both are counted as changes.
  const changes = held === 1 ? '1 check-in change' : `${held} check-in changes`;
  const text = !online
    ? held === 0
      ? 'You are offline. This is what was saved on this device.'
      : `You are offline. ${changes} will be sent when you are back online.`
    : `Still reaching Grow2gether. ${changes} will be sent as soon as it answers.`;

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.notice, { backgroundColor: theme.surfaceAlt, borderColor: theme.outline }]}>
      <CloudOff size={20} color={theme.text} strokeWidth={2.5} />
      <AppText variant="small" style={styles.text}>
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    borderWidth: border.width,
    borderRadius: radius.md,
  },
  text: {
    flex: 1,
  },
});
