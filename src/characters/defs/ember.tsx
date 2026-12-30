import { Ellipse, Path } from 'react-native-svg';

import { palette } from '@/theme/tokens';

import type { CharacterDef } from '../types';

/** A little flame with two sparks drifting off it. */
export const ember: CharacterDef = {
  name: 'Ember',
  blurb: 'A small flame that hates to go out.',
  accessoryGive: 0.5,
  defaultColor: 'coral',
  face: { eyeY: 124, eyeDx: 21, mouthY: 147 },
  accessoryPivot: { x: 100, y: 110 },

  renderAccessory: ({ outline }) => (
    <>
      <Path
        d="M30 62 L37 74 L30 86 L23 74 Z"
        fill={palette.sun}
        stroke={outline}
        strokeWidth={4.5}
        strokeLinejoin="round"
      />
      <Path
        d="M166 36 L172 46 L166 56 L160 46 Z"
        fill={palette.sun}
        stroke={outline}
        strokeWidth={4.5}
        strokeLinejoin="round"
      />
    </>
  ),

  renderBody: ({ body, bodyDeep, outline }) => (
    <>
      <Ellipse cx={78} cy={181} rx={14} ry={7} fill={bodyDeep} stroke={outline} strokeWidth={5} />
      <Ellipse cx={122} cy={181} rx={14} ry={7} fill={bodyDeep} stroke={outline} strokeWidth={5} />
      <Path
        d="M106 18 C114 46 152 62 162 112 C170 154 142 180 100 180 C58 180 30 154 38 114 C42 94 54 86 60 64 C70 80 82 78 86 62 C90 46 94 34 106 18 Z"
        fill={body}
        stroke={outline}
        strokeWidth={6}
        strokeLinejoin="round"
      />
      <Path
        d="M100 92 C124 100 142 122 140 146 C138 164 122 172 100 172 C78 172 62 164 60 146 C58 122 76 100 100 92 Z"
        fill="#FFFFFF"
        opacity={0.32}
      />
    </>
  ),
};
