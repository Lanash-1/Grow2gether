import { Ellipse, Path } from 'react-native-svg';

import type { CharacterDef } from '../types';

/** A low, wide river stone balancing a smaller one on its head. */
export const pebble: CharacterDef = {
  name: 'Pebble',
  blurb: 'Steady as a rock, one day at a time.',
  accessoryGive: 0.45,
  defaultColor: 'grape',
  face: { eyeY: 128, eyeDx: 26, mouthY: 151 },
  accessoryPivot: { x: 100, y: 82 },

  renderAccessory: ({ bodyDeep, outline }) => (
    <>
      <Path
        d="M76 70 C74 54 88 44 104 46 C120 48 130 58 126 70 C122 80 80 82 76 70 Z"
        fill={bodyDeep}
        stroke={outline}
        strokeWidth={5}
        strokeLinejoin="round"
      />
      <Ellipse cx={92} cy={57} rx={6} ry={3.5} fill="#FFFFFF" opacity={0.4} transform="rotate(-20 92 57)" />
    </>
  ),

  renderBody: ({ body, bodyDeep, outline }) => (
    <>
      <Ellipse cx={70} cy={181} rx={16} ry={7} fill={bodyDeep} stroke={outline} strokeWidth={5} />
      <Ellipse cx={130} cy={181} rx={16} ry={7} fill={bodyDeep} stroke={outline} strokeWidth={5} />
      <Path
        d="M96 76 C142 72 180 100 178 138 C176 168 144 180 100 180 C56 180 24 168 22 138 C20 104 52 80 96 76 Z"
        fill={body}
        stroke={outline}
        strokeWidth={6}
        strokeLinejoin="round"
      />
      <Ellipse cx={58} cy={104} rx={9} ry={15} fill="#FFFFFF" opacity={0.45} transform="rotate(48 58 104)" />
      <Ellipse cx={150} cy={104} rx={7} ry={4.5} fill={bodyDeep} opacity={0.7} />
      <Ellipse cx={160} cy={150} rx={5} ry={3.5} fill={bodyDeep} opacity={0.7} />
      <Ellipse cx={40} cy={150} rx={6} ry={4} fill={bodyDeep} opacity={0.7} />
    </>
  ),
};
