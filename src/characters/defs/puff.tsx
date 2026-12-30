import { Ellipse, Path } from 'react-native-svg';

import type { CharacterDef } from '../types';

/** A cloud with a wisp of cloud floating above it. */
export const puff: CharacterDef = {
  name: 'Puff',
  blurb: 'A daydreamer with its head in the clouds.',
  accessoryGive: 0.5,
  defaultColor: 'pink',
  face: { eyeY: 124, eyeDx: 25, mouthY: 148 },
  accessoryPivot: { x: 100, y: 118 },

  renderAccessory: ({ body, outline }) => (
    <Path
      d="M140 46 C132 46 130 36 138 33 C138 22 154 20 158 28 C166 24 176 30 172 38 C178 44 172 50 164 46 Z"
      fill={body}
      stroke={outline}
      strokeWidth={5}
      strokeLinejoin="round"
    />
  ),

  renderBody: ({ body, bodyDeep, outline }) => (
    <>
      <Ellipse cx={74} cy={181} rx={15} ry={7} fill={bodyDeep} stroke={outline} strokeWidth={5} />
      <Ellipse cx={126} cy={181} rx={15} ry={7} fill={bodyDeep} stroke={outline} strokeWidth={5} />
      <Path
        d="M54 178 C28 180 14 154 28 136 C12 118 26 90 52 92 C54 66 86 54 106 70 C124 54 158 62 160 90 C184 92 194 122 176 138 C190 158 172 180 148 178 Z"
        fill={body}
        stroke={outline}
        strokeWidth={6}
        strokeLinejoin="round"
      />
      <Path
        d="M46 112 C48 104 54 100 62 100"
        stroke="#FFFFFF"
        strokeWidth={9}
        strokeLinecap="round"
        fill="none"
        opacity={0.55}
      />
    </>
  ),
};
