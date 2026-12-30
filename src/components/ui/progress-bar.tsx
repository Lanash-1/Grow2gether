import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { useEased } from '@/lib/use-eased';
import { accents, border, radius, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export type ProgressBarProps = {
  /** From 0 to 1. */
  progress: number;
  tone?: AccentName;
  /** Read by screen readers, such as "42.5 of 100 km". */
  label: string;
};

/** A bar that fills from the left, and glides when its progress changes. */
export function ProgressBar({ progress, tone = 'leaf', label }: ProgressBarProps) {
  const theme = useTheme();
  const clamped = Math.min(1, Math.max(0, progress));
  const shown = useEased(clamped);
  const fillStyle = useAnimatedStyle(() => ({ width: `${shown.get() * 100}%` }));

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      style={[styles.track, { borderColor: theme.outline, backgroundColor: theme.surfaceAlt }]}>
      {clamped > 0 ? (
        <Animated.View
          style={[
            styles.fill,
            {
              backgroundColor: accents[tone].face,
              borderColor: theme.outline,
              // The fill's own edge, until it meets the end of the track.
              borderRightWidth: clamped < 1 ? border.width : 0,
            },
            fillStyle,
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 18,
    overflow: 'hidden',
    borderRadius: radius.pill,
    borderWidth: border.width,
  },
  fill: {
    height: '100%',
    // Keeps a sliver visible for the first few percent.
    minWidth: 10,
  },
});
