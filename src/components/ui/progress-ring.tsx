import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { accents, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export type ProgressRingProps = {
  /** From 0 to 1. */
  progress: number;
  size?: number;
  thickness?: number;
  tone?: AccentName;
  /** Read by screen readers, such as "2 of 5 habits done". */
  label: string;
  /** Shown in the middle of the ring. */
  children?: ReactNode;
};

/** A ring that fills clockwise from the top. */
export function ProgressRing({
  progress,
  size = 96,
  thickness = 12,
  tone = 'leaf',
  label,
  children,
}: ProgressRingProps) {
  const theme = useTheme();
  const clamped = Math.min(1, Math.max(0, progress));
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      style={{ width: size, height: size }}>
      <Svg width={size} height={size} style={styles.ring}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={theme.surfaceAlt}
          strokeWidth={thickness}
          fill="none"
        />
        {clamped > 0 ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={accents[tone].face}
            strokeWidth={thickness}
            strokeLinecap="round"
            strokeDasharray={`${circumference * clamped} ${circumference}`}
            fill="none"
          />
        ) : null}
      </Svg>
      <View style={styles.center}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  ring: {
    // Start the stroke at twelve o'clock instead of three.
    transform: [{ rotate: '-90deg' }],
  },
  center: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
