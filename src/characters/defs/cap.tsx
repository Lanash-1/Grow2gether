import { Circle, Ellipse, Path } from 'react-native-svg';

import { palette } from '@/theme/tokens';

import type { CharacterDef } from '../types';

/** A mushroom whose spotted cap tips and wobbles like a hat. */
export const cap: CharacterDef = {
  name: 'Cap',
  blurb: 'A mushroom that grows best in good company.',
  accessoryGive: 0.3,
  defaultColor: 'coral',
  face: { eyeY: 132, eyeDx: 19, mouthY: 153 },
  accessoryPivot: { x: 100, y: 104 },

  renderAccessory: ({ body, outline }) => (
    <>
      <Path
        d="M100 22 C148 22 182 56 182 92 C182 106 166 110 100 110 C34 110 18 106 18 92 C18 56 52 22 100 22 Z"
        fill={body}
        stroke={outline}
        strokeWidth={6}
        strokeLinejoin="round"
      />
      <Circle cx={66} cy={62} r={12} fill="#FFFFFF" opacity={0.85} />
      <Circle cx={118} cy={48} r={9} fill="#FFFFFF" opacity={0.85} />
      <Circle cx={150} cy={80} r={10} fill="#FFFFFF" opacity={0.85} />
      <Circle cx={36} cy={90} r={6} fill="#FFFFFF" opacity={0.85} />
    </>
  ),

  renderBody: ({ bodyDeep, outline }) => (
    <>
      <Ellipse cx={80} cy={181} rx={14} ry={7} fill={bodyDeep} stroke={outline} strokeWidth={5} />
      <Ellipse cx={120} cy={181} rx={14} ry={7} fill={bodyDeep} stroke={outline} strokeWidth={5} />
      <Path
        d="M66 104 C60 104 56 110 56 118 L52 152 C50 170 70 180 100 180 C130 180 150 170 148 152 L144 118 C144 110 140 104 134 104 Z"
        fill={palette.cream}
        stroke={outline}
        strokeWidth={6}
        strokeLinejoin="round"
      />
    </>
  ),
};
