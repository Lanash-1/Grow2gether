import { Ellipse, Path } from 'react-native-svg';

import type { CharacterDef } from '../types';

/** A water drop with a smaller drop tagging along. */
export const drop: CharacterDef = {
  name: 'Drop',
  blurb: 'Goes with the flow and never skips a day.',
  accessoryGive: 0.5,
  defaultColor: 'sky',
  face: { eyeY: 126, eyeDx: 21, mouthY: 149 },
  accessoryPivot: { x: 100, y: 120 },

  renderAccessory: ({ body, outline }) => (
    <Path
      d="M160 26 C166 38 174 46 174 54 A14 14 0 0 1 146 54 C146 46 154 38 160 26 Z"
      fill={body}
      stroke={outline}
      strokeWidth={5}
      strokeLinejoin="round"
    />
  ),

  renderBody: ({ body, bodyDeep, outline }) => (
    <>
      <Ellipse cx={78} cy={181} rx={14} ry={7} fill={bodyDeep} stroke={outline} strokeWidth={5} />
      <Ellipse cx={122} cy={181} rx={14} ry={7} fill={bodyDeep} stroke={outline} strokeWidth={5} />
      <Path
        d="M100 22 C110 52 164 92 164 128 C164 160 138 180 100 180 C62 180 36 160 36 128 C36 92 90 52 100 22 Z"
        fill={body}
        stroke={outline}
        strokeWidth={6}
        strokeLinejoin="round"
      />
      <Path
        d="M62 104 C56 114 52 124 54 134"
        stroke="#FFFFFF"
        strokeWidth={9}
        strokeLinecap="round"
        fill="none"
        opacity={0.5}
      />
    </>
  ),
};
