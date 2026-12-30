import { Circle, Ellipse, G, Path } from 'react-native-svg';

import { palette } from '@/theme/tokens';

import type { FaceAnchor, Mood } from './types';

const INK = palette.ink;
const CENTER = 100;

type FaceProps = { mood: Mood; anchor: FaceAnchor };

/**
 * The eyes for a mood. Kept apart from the rest of the face so the rig can
 * squeeze this layer to blink.
 */
export function Eyes({ mood, anchor }: FaceProps) {
  const { eyeY, eyeDx } = anchor;
  const xs = [CENTER - eyeDx, CENTER + eyeDx];

  if (mood === 'celebrating') {
    // Closed, smiling eyes.
    return (
      <>
        {xs.map((x) => (
          <Path
            key={x}
            d={`M${x - 11} ${eyeY + 4} Q${x} ${eyeY - 12} ${x + 11} ${eyeY + 4}`}
            stroke={INK}
            strokeWidth={6}
            strokeLinecap="round"
            fill="none"
          />
        ))}
      </>
    );
  }

  const radius = mood === 'worried' ? 7.5 : mood === 'cheering' ? 11 : 9.5;
  // A character that is down looks at the ground.
  const dy = mood === 'down' ? 4 : 0;

  return (
    <>
      {xs.map((x) => (
        <G key={x}>
          <Circle cx={x} cy={eyeY + dy} r={radius} fill={INK} />
          <Circle cx={x - 3} cy={eyeY + dy - 3.5} r={radius * 0.34} fill="#FFFFFF" />
          {mood === 'cheering' ? (
            <Circle cx={x + 3.5} cy={eyeY + 3.5} r={radius * 0.2} fill="#FFFFFF" />
          ) : null}
        </G>
      ))}
    </>
  );
}

/** Brows, cheeks and mouth for a mood. */
export function Face({ mood, anchor }: FaceProps) {
  const { eyeY, eyeDx, mouthY } = anchor;
  const left = CENTER - eyeDx;
  const right = CENTER + eyeDx;

  return (
    <>
      <Brows mood={mood} left={left} right={right} eyeY={eyeY} />
      {mood === 'idle' || mood === 'celebrating' || mood === 'cheering' ? (
        <>
          <Ellipse cx={left - 17} cy={eyeY + 15} rx={8} ry={5.5} fill={palette.pink} opacity={0.75} />
          <Ellipse cx={right + 17} cy={eyeY + 15} rx={8} ry={5.5} fill={palette.pink} opacity={0.75} />
        </>
      ) : null}
      <Mouth mood={mood} y={mouthY} />
    </>
  );
}

function Brows({
  mood,
  left,
  right,
  eyeY,
}: {
  mood: Mood;
  left: number;
  right: number;
  eyeY: number;
}) {
  // Offsets of a brow's outer and inner ends from the eye center: [dx, dy],
  // written for the left eye and mirrored for the right.
  let outer: [number, number];
  let inner: [number, number];
  if (mood === 'fired_up') {
    // Slanting down toward the nose: determined.
    outer = [-12, -21];
    inner = [9, -13];
  } else if (mood === 'worried') {
    // Slanting up toward the nose: anxious.
    outer = [-12, -14];
    inner = [8, -22];
  } else if (mood === 'down') {
    outer = [-12, -11];
    inner = [7, -17];
  } else {
    return null;
  }

  const brow = (x: number, side: 1 | -1) => (
    <Path
      d={`M${x + side * outer[0]} ${eyeY + outer[1]} L${x + side * inner[0]} ${eyeY + inner[1]}`}
      stroke={INK}
      strokeWidth={5.5}
      strokeLinecap="round"
      fill="none"
    />
  );

  return (
    <>
      {brow(left, 1)}
      {brow(right, -1)}
    </>
  );
}

function Mouth({ mood, y }: { mood: Mood; y: number }) {
  const x = CENTER;

  switch (mood) {
    case 'celebrating':
      // Wide open, with a tongue.
      return (
        <G>
          <Path
            d={`M${x - 17} ${y - 7} Q${x} ${y + 24} ${x + 17} ${y - 7} Z`}
            fill="#4A1D33"
            stroke={INK}
            strokeWidth={5}
            strokeLinejoin="round"
          />
          <Ellipse cx={x} cy={y + 7} rx={7} ry={4.5} fill={palette.coral} />
        </G>
      );
    case 'cheering':
      return (
        <Path
          d={`M${x - 12} ${y - 5} Q${x} ${y + 17} ${x + 12} ${y - 5} Z`}
          fill="#4A1D33"
          stroke={INK}
          strokeWidth={5}
          strokeLinejoin="round"
        />
      );
    case 'fired_up':
      // A grin showing teeth.
      return (
        <Path
          d={`M${x - 18} ${y - 6} Q${x} ${y + 16} ${x + 18} ${y - 6} Z`}
          fill="#FFFFFF"
          stroke={INK}
          strokeWidth={5}
          strokeLinejoin="round"
        />
      );
    case 'worried':
      return (
        <Path
          d={`M${x - 12} ${y} Q${x - 6} ${y - 7} ${x} ${y} Q${x + 6} ${y + 7} ${x + 12} ${y}`}
          stroke={INK}
          strokeWidth={5}
          strokeLinecap="round"
          fill="none"
        />
      );
    case 'down':
      return (
        <Path
          d={`M${x - 12} ${y + 5} Q${x} ${y - 7} ${x + 12} ${y + 5}`}
          stroke={INK}
          strokeWidth={5}
          strokeLinecap="round"
          fill="none"
        />
      );
    default:
      return (
        <Path
          d={`M${x - 12} ${y - 4} Q${x} ${y + 9} ${x + 12} ${y - 4}`}
          stroke={INK}
          strokeWidth={5}
          strokeLinecap="round"
          fill="none"
        />
      );
  }
}
