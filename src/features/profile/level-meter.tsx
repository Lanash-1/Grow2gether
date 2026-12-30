import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { AppText } from '@/components/ui/app-text';
import { useEased } from '@/lib/use-eased';
import { accents, border, radius, space } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import { levelForXp } from './levels';

export type LevelMeterProps = {
  xp: number;
};

/** A person's level, their XP, and how far they are through the level. */
export function LevelMeter({ xp }: LevelMeterProps) {
  const theme = useTheme();
  const level = levelForXp(xp);
  const percent = Math.round(level.progress * 100);
  // The fill glides as XP arrives.
  const shown = useEased(level.progress, 700);
  const fillStyle = useAnimatedStyle(() => ({ width: `${shown.get() * 100}%` }));

  return (
    <View style={styles.root}>
      <View style={styles.row}>
        <AppText variant="label">
          Level {level.level} · {level.title}
        </AppText>
        <AppText variant="label" soft>
          {xp} XP
        </AppText>
      </View>
      <View
        style={[styles.track, { backgroundColor: theme.surfaceAlt, borderColor: theme.outline }]}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 100, now: percent }}>
        <Animated.View style={[styles.fill, { backgroundColor: accents.sun.face }, fillStyle]} />
      </View>
      <AppText variant="small" soft>
        {level.xpToNext === null ? 'Top level reached.' : `${level.xpToNext} XP to the next level.`}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    alignSelf: 'stretch',
    gap: space.sm,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  track: {
    height: 16,
    borderRadius: radius.pill,
    borderWidth: border.width,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
  },
});
