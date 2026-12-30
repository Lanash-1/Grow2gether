import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Ellipse, Path } from 'react-native-svg';

import { accents, palette, type AccentName } from '@/theme/tokens';

import { CHARACTERS } from './defs';
import { Eyes, Face } from './face';
import { MOOD_LABELS, type CharacterColors, type CharacterKind, type Mood } from './types';

/** Side of the square drawing space every character is drawn in. */
const BOX = 200;
const VIEW_BOX = `0 0 ${BOX} ${BOX}`;
/** Height of the feet in the drawing space; the body squashes toward it. */
const GROUND_Y = 184;
/** How high a celebrating character hops, in drawing units. */
const HOP_HEIGHT = 46;

type Motion = {
  /** Milliseconds for half a breathing or bouncing cycle. */
  half: number;
  /** How far the body rises over a cycle, in drawing units. */
  lift: number;
  /** How much the body stretches at the top of a cycle. */
  stretch: number;
  /** Resting height of the body; below 1 it sags. */
  posture: number;
  /** Degrees the accessory swings either side of its rest angle. */
  sway: number;
  /** Rest angle of the accessory, in degrees. */
  lean: number;
  /** Degrees the whole body rocks from side to side. */
  rock: number;
  /** Sideways tremble, in drawing units. */
  tremble: number;
};

const MOTION: Record<Mood, Motion> = {
  idle: { half: 1600, lift: 3, stretch: 0.03, posture: 1, sway: 5, lean: 0, rock: 0, tremble: 0 },
  celebrating: { half: 500, lift: 0, stretch: 0.02, posture: 1, sway: 14, lean: 0, rock: 0, tremble: 0 },
  fired_up: { half: 330, lift: 9, stretch: 0.05, posture: 1, sway: 10, lean: 0, rock: 0, tremble: 0 },
  worried: { half: 900, lift: 1, stretch: 0.015, posture: 1, sway: 3, lean: 10, rock: 0, tremble: 2.5 },
  down: { half: 2400, lift: 0, stretch: 0.02, posture: 0.94, sway: 2, lean: 34, rock: 0, tremble: 0 },
  cheering: { half: 420, lift: 5, stretch: 0.03, posture: 1, sway: 12, lean: 0, rock: 7, tremble: 0 },
};

export type CharacterProps = {
  kind?: CharacterKind;
  /** Body color. Defaults to the character's own color. */
  color?: AccentName;
  mood?: Mood;
  /** Width and height in pixels. */
  size?: number;
  /**
   * Turn motion off, for small avatars in long lists. It is always off for
   * people who have asked their device for less motion.
   */
  animated?: boolean;
  /** Read out by screen readers, such as the character's name. */
  label?: string;
};

/**
 * An animated character. The body and accessory come from the character's
 * definition; the face, moods and motion are shared by every character.
 */
export function Character({
  kind = 'sprout',
  color,
  mood = 'idle',
  size = 120,
  animated: wantsMotion = true,
  label,
}: CharacterProps) {
  const animated = !useReducedMotion() && wantsMotion;
  const def = CHARACTERS[kind];
  const accent = accents[color ?? def.defaultColor];
  const colors: CharacterColors = {
    body: accent.face,
    bodyDeep: accent.edge,
    outline: palette.ink,
  };
  const motion = MOTION[mood];
  const k = size / BOX;

  // cycle: breathing and bouncing, back and forth between 0 and 1.
  const cycle = useSharedValue(0);
  // hop: 0 on the ground, 1 at the top of a jump.
  const hop = useSharedValue(0);
  // blink: 1 while the eyes are shut.
  const blink = useSharedValue(0);
  // fx: runs 0 to 1 over and over, driving the particles around the character.
  const fx = useSharedValue(0);

  useEffect(() => {
    cycle.set(0);
    hop.set(0);
    blink.set(0);
    fx.set(0);
    if (!animated) return;

    cycle.set(
      withRepeat(
        withTiming(1, { duration: motion.half, easing: Easing.inOut(Easing.quad) }),
        -1,
        true,
      ),
    );
    blink.set(
      withRepeat(
        withSequence(
          withDelay(2600, withTiming(1, { duration: 70 })),
          withTiming(0, { duration: 110 }),
        ),
        -1,
      ),
    );
    fx.set(withRepeat(withTiming(1, { duration: 1500, easing: Easing.linear }), -1));
    if (mood === 'celebrating') {
      hop.set(
        withRepeat(
          withSequence(
            withTiming(1, { duration: 260, easing: Easing.out(Easing.quad) }),
            withTiming(0, { duration: 260, easing: Easing.in(Easing.quad) }),
            withTiming(0, { duration: 420 }),
          ),
          -1,
        ),
      );
    }

    return () => {
      cancelAnimation(cycle);
      cancelAnimation(hop);
      cancelAnimation(blink);
      cancelAnimation(fx);
    };
  }, [animated, mood, motion.half, cycle, hop, blink, fx]);

  const { lift, stretch, posture, rock, tremble } = motion;
  const give = def.accessoryGive ?? 1;
  const sway = motion.sway * give;
  const lean = motion.lean * give;
  const hopTilt = 10 * give;

  const bodyStyle = useAnimatedStyle(() => {
    const t = cycle.get();
    const h = hop.get();
    return {
      transform: [
        { translateX: tremble * Math.sin(t * Math.PI * 6) * k },
        { translateY: -(lift * t + HOP_HEIGHT * h) * k },
        { rotate: `${rock * (t * 2 - 1)}deg` },
        { scaleX: 1 - stretch * 0.6 * t + (1 - posture) * 0.6 },
        { scaleY: posture + stretch * t + 0.07 * h },
      ],
    };
  });

  const accessoryStyle = useAnimatedStyle(() => {
    const t = cycle.get();
    return {
      transform: [{ rotate: `${lean + sway * (t * 2 - 1) - hopTilt * hop.get()}deg` }],
    };
  });

  const eyesStyle = useAnimatedStyle(() => ({
    transform: [{ scaleY: 1 - 0.92 * blink.get() }],
  }));

  const shadowStyle = useAnimatedStyle(() => ({
    opacity: 1 - 0.5 * hop.get(),
    transform: [{ scaleX: 1 - 0.3 * hop.get() }],
  }));

  const flameStyle = useAnimatedStyle(() => {
    const t = cycle.get();
    return {
      transform: [{ scaleX: 1 - 0.04 * t }, { scaleY: 1 + 0.07 * t }],
    };
  });

  const pivot = def.accessoryPivot ?? { x: BOX / 2, y: BOX / 2 };

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label ? `${label}, ${MOOD_LABELS[mood].toLowerCase()}` : MOOD_LABELS[mood]}
      style={{ width: size, height: size }}>
      <Animated.View style={[StyleSheet.absoluteFill, shadowStyle]}>
        <Svg width={size} height={size} viewBox={VIEW_BOX}>
          <Ellipse cx={100} cy={189} rx={50} ry={7} fill={palette.ink} opacity={0.18} />
        </Svg>
      </Animated.View>

      {mood === 'fired_up' ? (
        <Animated.View
          style={[StyleSheet.absoluteFill, { transformOrigin: `50% ${pct(GROUND_Y)}` }, flameStyle]}>
          <Svg width={size} height={size} viewBox={VIEW_BOX}>
            <Path
              d="M100 6 C116 32 152 44 174 92 C192 134 172 190 100 190 C28 190 8 134 26 92 C36 68 44 60 54 34 C62 54 72 58 84 50 C82 34 88 20 100 6 Z"
              fill={palette.coral}
              stroke={palette.ink}
              strokeWidth={5}
              strokeLinejoin="round"
            />
            <Path
              d="M100 44 C112 62 140 72 156 106 C170 138 154 178 100 178 C46 178 30 138 44 106 C52 90 58 84 66 68 C72 80 80 84 88 78 C88 64 92 54 100 44 Z"
              fill={palette.sun}
            />
          </Svg>
        </Animated.View>
      ) : null}

      <Animated.View
        style={[StyleSheet.absoluteFill, { transformOrigin: `50% ${pct(GROUND_Y)}` }, bodyStyle]}>
        {def.renderAccessory ? (
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              { transformOrigin: `${pct(pivot.x)} ${pct(pivot.y)}` },
              accessoryStyle,
            ]}>
            <Svg width={size} height={size} viewBox={VIEW_BOX}>
              {def.renderAccessory(colors)}
            </Svg>
          </Animated.View>
        ) : null}

        <Svg width={size} height={size} viewBox={VIEW_BOX} style={StyleSheet.absoluteFill}>
          {def.renderBody(colors)}
          <Face mood={mood} anchor={def.face} />
        </Svg>

        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { transformOrigin: `50% ${pct(def.face.eyeY)}` },
            eyesStyle,
          ]}>
          <Svg width={size} height={size} viewBox={VIEW_BOX}>
            <Eyes mood={mood} anchor={def.face} />
          </Svg>
        </Animated.View>
      </Animated.View>

      {animated ? <Particles mood={mood} fx={fx} k={k} /> : null}
    </View>
  );
}

function pct(units: number): `${number}%` {
  return `${(units / BOX) * 100}%`;
}

type ParticleShape = 'sparkle' | 'drop' | 'heart';
type ParticleSpec = {
  shape: ParticleShape;
  /** Center in the drawing space. */
  x: number;
  y: number;
  /** Side of the particle in drawing units. */
  size: number;
  /** Where in the shared 0-1 loop this particle starts. */
  offset: number;
};

const PARTICLES: Partial<Record<Mood, ParticleSpec[]>> = {
  celebrating: [
    { shape: 'sparkle', x: 26, y: 58, size: 34, offset: 0 },
    { shape: 'sparkle', x: 176, y: 44, size: 40, offset: 0.3 },
    { shape: 'sparkle', x: 18, y: 128, size: 26, offset: 0.55 },
    { shape: 'sparkle', x: 182, y: 120, size: 30, offset: 0.8 },
  ],
  worried: [{ shape: 'drop', x: 164, y: 64, size: 26, offset: 0 }],
  cheering: [
    { shape: 'heart', x: 24, y: 92, size: 30, offset: 0 },
    { shape: 'heart', x: 176, y: 78, size: 36, offset: 0.5 },
  ],
};

function Particles({ mood, fx, k }: { mood: Mood; fx: SharedValue<number>; k: number }) {
  const specs = PARTICLES[mood];
  if (!specs) return null;
  return (
    <>
      {specs.map((spec, i) => (
        <Particle key={`${mood}-${i}`} spec={spec} fx={fx} k={k} />
      ))}
    </>
  );
}

function Particle({ spec, fx, k }: { spec: ParticleSpec; fx: SharedValue<number>; k: number }) {
  const { shape, offset } = spec;
  const side = spec.size * k;

  const style = useAnimatedStyle(() => {
    const p = (fx.get() + offset) % 1;
    const swell = Math.sin(Math.PI * p);
    if (shape === 'sparkle') {
      return {
        opacity: swell,
        transform: [{ scale: 0.4 + 0.6 * swell }, { rotate: `${p * 120}deg` }],
      };
    }
    if (shape === 'drop') {
      return {
        opacity: p < 0.15 ? p / 0.15 : 1 - (p - 0.15) / 0.85,
        transform: [{ translateY: p * 36 * k }],
      };
    }
    return {
      opacity: swell,
      transform: [{ translateY: -p * 38 * k }, { scale: 0.7 + 0.5 * p }],
    };
  });

  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: spec.x * k - side / 2,
          top: spec.y * k - side / 2,
          width: side,
          height: side,
        },
        style,
      ]}>
      <Svg width={side} height={side} viewBox="-16 -16 32 32">
        <ParticleShapePath shape={shape} />
      </Svg>
    </Animated.View>
  );
}

function ParticleShapePath({ shape }: { shape: ParticleShape }) {
  if (shape === 'sparkle') {
    return (
      <Path
        d="M0 -13 Q2.5 -2.5 13 0 Q2.5 2.5 0 13 Q-2.5 2.5 -13 0 Q-2.5 -2.5 0 -13 Z"
        fill={palette.sun}
        stroke={palette.ink}
        strokeWidth={2.5}
        strokeLinejoin="round"
      />
    );
  }
  if (shape === 'drop') {
    return (
      <Path
        d="M0 -12 C7 -2 9 2 9 5 A9 9 0 0 1 -9 5 C-9 2 -7 -2 0 -12 Z"
        fill={palette.sky}
        stroke={palette.ink}
        strokeWidth={2.5}
        strokeLinejoin="round"
      />
    );
  }
  return (
    <Path
      d="M0 11 C-17 -1 -11 -14 0 -5 C11 -14 17 -1 0 11 Z"
      fill={palette.coral}
      stroke={palette.ink}
      strokeWidth={2.5}
      strokeLinejoin="round"
    />
  );
}
