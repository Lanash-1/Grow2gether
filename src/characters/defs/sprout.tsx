import { Ellipse, Path } from 'react-native-svg';

import { palette } from '@/theme/tokens';

import type { CharacterDef } from '../types';

/** A round seedling with two leaves growing from its head. */
export const sprout: CharacterDef = {
  name: 'Sprout',
  blurb: 'A seedling with big plans.',
  defaultColor: 'leaf',
  face: { eyeY: 118, eyeDx: 22, mouthY: 142 },
  accessoryPivot: { x: 100, y: 56 },

  renderAccessory: ({ outline }) => (
    <>
      <Path
        d="M100 60 L100 36"
        stroke={outline}
        strokeWidth={7}
        strokeLinecap="round"
        fill="none"
      />
      <Path
        d="M100 38 C112 14 138 10 148 17 C146 37 123 49 100 38 Z"
        fill={palette.leaf}
        stroke={outline}
        strokeWidth={5}
        strokeLinejoin="round"
      />
      <Path
        d="M100 42 C91 25 71 21 62 27 C65 43 83 51 100 42 Z"
        fill={palette.leafDeep}
        stroke={outline}
        strokeWidth={5}
        strokeLinejoin="round"
      />
    </>
  ),

  renderBody: ({ body, bodyDeep, outline }) => (
    <>
      <Ellipse cx={76} cy={180} rx={15} ry={8} fill={bodyDeep} stroke={outline} strokeWidth={5} />
      <Ellipse cx={124} cy={180} rx={15} ry={8} fill={bodyDeep} stroke={outline} strokeWidth={5} />
      <Path
        d="M100 52 C141 52 166 84 166 122 C166 160 139 180 100 180 C61 180 34 160 34 122 C34 84 59 52 100 52 Z"
        fill={body}
        stroke={outline}
        strokeWidth={6}
        strokeLinejoin="round"
      />
      <Ellipse
        cx={68}
        cy={88}
        rx={9}
        ry={16}
        fill="#FFFFFF"
        opacity={0.45}
        transform="rotate(32 68 88)"
      />
    </>
  ),
};
