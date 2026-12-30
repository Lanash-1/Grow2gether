import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { palette } from '@/theme/tokens';

const COLORS = [palette.leaf, palette.sun, palette.coral, palette.sky, palette.grape, palette.pink];
/** How long a burst takes to fly out and fall away, in milliseconds. */
const DURATION = 2400;

type Piece = {
  /** Sideways speed: the share of the width covered over the burst. */
  vx: number;
  /** Upward launch speed, in heights per burst. */
  vy: number;
  /** Full turns made over the burst. */
  spin: number;
  size: number;
  color: string;
  round: boolean;
  /** Share of the burst this piece waits before launching. */
  delay: number;
};

/** The same scatter every time, so rendering stays pure. */
function scatter(count: number): Piece[] {
  let seed = 20261230;
  const next = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  return Array.from({ length: count }, (_, i) => ({
    vx: (next() * 2 - 1) * 0.58,
    vy: 0.9 + next() * 1.0,
    spin: (next() * 2 - 1) * 3,
    size: 8 + next() * 8,
    color: COLORS[i % COLORS.length],
    round: next() < 0.3,
    delay: next() * 0.12,
  }));
}

const PIECES = scatter(44);
/** The pull on the pieces, in heights per burst squared. */
const GRAVITY = 2.6;

export type ConfettiProps = {
  /** A burst is thrown each time this changes to a new number above zero. */
  burst: number;
  /** Where the burst starts, as a share of the height from the top. */
  from?: number;
  /** Space to leave clear at the left, such as a sidebar the burst is not over. */
  inset?: number;
};

/**
 * Confetti thrown over whatever it is laid on top of. It fills its parent,
 * lets touches through, and stays out of the way of people who have asked
 * their device for less motion.
 */
export function Confetti({ burst, from = 0.45, inset = 0 }: ConfettiProps) {
  const reduceMotion = useReducedMotion();
  const [box, setBox] = useState({ width: 0, height: 0 });
  // 1 is "landed": every piece is invisible until a burst winds this back.
  const progress = useSharedValue(1);

  useEffect(() => {
    if (burst <= 0 || reduceMotion) return;
    progress.set(0);
    progress.set(withTiming(1, { duration: DURATION, easing: Easing.linear }));
    return () => cancelAnimation(progress);
  }, [burst, reduceMotion, progress]);

  if (reduceMotion) return null;

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      // Clipped: a piece that flies past the edge must not widen the page,
      // which in a browser would let it scroll sideways.
      style={[StyleSheet.absoluteFill, { left: inset, overflow: 'hidden' }]}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        if (width !== box.width || height !== box.height) setBox({ width, height });
      }}>
      {box.width > 0
        ? PIECES.map((piece, i) => (
            <ConfettiPiece
              key={i}
              piece={piece}
              progress={progress}
              width={box.width}
              height={box.height}
              from={from}
            />
          ))
        : null}
    </View>
  );
}

function ConfettiPiece({
  piece,
  progress,
  width,
  height,
  from,
}: {
  piece: Piece;
  progress: SharedValue<number>;
  width: number;
  height: number;
  from: number;
}) {
  const { vx, vy, spin, delay } = piece;

  const style = useAnimatedStyle(() => {
    const p = Math.max(0, (progress.get() - delay) / (1 - delay));
    // Thrown up and out, then pulled down: the fall grows with the square of time.
    const x = vx * p * width;
    const y = (-vy * p + GRAVITY * p * p) * height;
    return {
      opacity: p <= 0 || p >= 1 ? 0 : p > 0.8 ? (1 - p) / 0.2 : 1,
      transform: [
        { translateX: x },
        { translateY: y },
        { rotate: `${spin * p * 360}deg` },
        { rotateX: `${spin * p * 540}deg` },
      ],
    };
  });

  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: width / 2 - piece.size / 2,
          top: height * from,
          width: piece.size,
          height: piece.round ? piece.size : piece.size * 0.55,
          borderRadius: piece.round ? piece.size / 2 : 2,
          backgroundColor: piece.color,
        },
        style,
      ]}
    />
  );
}
