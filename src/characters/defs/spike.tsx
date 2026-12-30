import { Ellipse, Path } from 'react-native-svg';

import type { CharacterDef } from '../types';

/** A round little creature with a crest of spikes that bristles as it moves. */
export const spike: CharacterDef = {
  name: 'Spike',
  blurb: 'Prickly about missed days, soft inside.',
  accessoryGive: 0.5,
  defaultColor: 'leaf',
  face: { eyeY: 124, eyeDx: 22, mouthY: 147 },
  accessoryPivot: { x: 100, y: 124 },

  renderAccessory: ({ bodyDeep, outline }) => (
    <Path
      d="M47.4 104.8 L22.1 79 L57.1 88 L42.1 55.1 L72 75.5 L69.2 39.4 L90.3 68.9 L100 34 L109.7 68.9 L130.8 39.4 L128 75.5 L157.9 55.1 L142.9 88 L177.9 79 L152.6 104.8 Z"
      fill={bodyDeep}
      stroke={outline}
      strokeWidth={5}
      strokeLinejoin="round"
    />
  ),

  renderBody: ({ body, bodyDeep, outline }) => (
    <>
      <Ellipse cx={76} cy={181} rx={15} ry={7} fill={bodyDeep} stroke={outline} strokeWidth={5} />
      <Ellipse cx={124} cy={181} rx={15} ry={7} fill={bodyDeep} stroke={outline} strokeWidth={5} />
      <Path
        d="M100 62 C140 62 164 92 164 126 C164 160 138 180 100 180 C62 180 36 160 36 126 C36 92 60 62 100 62 Z"
        fill={body}
        stroke={outline}
        strokeWidth={6}
        strokeLinejoin="round"
      />
      <Ellipse cx={68} cy={94} rx={8} ry={14} fill="#FFFFFF" opacity={0.45} transform="rotate(34 68 94)" />
    </>
  ),
};
