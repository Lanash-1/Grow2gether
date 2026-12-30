import { Ellipse, Path } from 'react-native-svg';

import { palette } from '@/theme/tokens';

import type { CharacterDef } from '../types';

/** A plump star standing on two of its points, with a twinkle either side. */
export const nova: CharacterDef = {
  name: 'Nova',
  blurb: 'A little star that loves a winning streak.',
  accessoryGive: 0.4,
  defaultColor: 'sun',
  face: { eyeY: 104, eyeDx: 19, mouthY: 126 },
  accessoryPivot: { x: 100, y: 108 },

  renderAccessory: ({ outline }) => (
    <>
      <Path
        d="M22 22 Q24.5 31.5 34 34 Q24.5 36.5 22 46 Q19.5 36.5 10 34 Q19.5 31.5 22 22 Z"
        fill={palette.white}
        stroke={outline}
        strokeWidth={4}
        strokeLinejoin="round"
      />
      <Path
        d="M176 14 Q178 21 185 23 Q178 25 176 32 Q174 25 167 23 Q174 21 176 14 Z"
        fill={palette.white}
        stroke={outline}
        strokeWidth={4}
        strokeLinejoin="round"
      />
    </>
  ),

  renderBody: ({ body, outline }) => (
    <>
      <Path
        d="M85.3 35.8 Q100 4 114.7 35.8 Q129.4 67.5 164.2 71.7 Q198.9 75.9 173.2 99.7 Q147.6 123.5 154.3 157.8 Q161.1 192.1 130.6 175.1 Q100 158 69.5 175.1 Q38.9 192.1 45.6 157.8 Q52.4 123.5 26.8 99.7 Q1.1 75.9 35.8 71.7 Q70.6 67.5 85.3 35.8 Z"
        fill={body}
        stroke={outline}
        strokeWidth={6}
        strokeLinejoin="round"
      />
      <Ellipse cx={82} cy={58} rx={6} ry={12} fill="#FFFFFF" opacity={0.5} transform="rotate(24 82 58)" />
    </>
  ),
};
