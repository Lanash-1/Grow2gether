import type { ReactNode } from 'react';

import type { AccentName } from '@/theme/tokens';

export const MOODS = ['idle', 'celebrating', 'fired_up', 'worried', 'down', 'cheering'] as const;

/**
 * What a character is feeling, derived from its owner's day:
 * - idle: nothing notable
 * - celebrating: just checked in
 * - fired_up: a streak of 7 or more is alive
 * - worried: habits still pending late in the day
 * - down: missed a scheduled habit yesterday
 * - cheering: sending a reaction or nudge
 */
export type Mood = (typeof MOODS)[number];

export const MOOD_LABELS: Record<Mood, string> = {
  idle: 'Idle',
  celebrating: 'Celebrating',
  fired_up: 'Fired up',
  worried: 'Worried',
  down: 'Down',
  cheering: 'Cheering',
};

export const CHARACTER_KINDS = ['sprout'] as const;
export type CharacterKind = (typeof CHARACTER_KINDS)[number];

/** Colors handed to a character's drawing functions. */
export type CharacterColors = {
  body: string;
  bodyDeep: string;
  outline: string;
};

/** Where the shared face is placed on a body, in the 200x200 drawing space. */
export type FaceAnchor = {
  /** Vertical center of the eyes. */
  eyeY: number;
  /** Distance of each eye from the center line. */
  eyeDx: number;
  /** Vertical center of the mouth. */
  mouthY: number;
};

/**
 * A character is a body and an optional accessory drawn in a 200x200 space.
 * The face, the moods and all motion come from the shared rig, so a new
 * character only needs its shapes.
 */
export type CharacterDef = {
  name: string;
  renderBody: (colors: CharacterColors) => ReactNode;
  /** Drawn behind the body and swayed around `accessoryPivot`. */
  renderAccessory?: (colors: CharacterColors) => ReactNode;
  /** Sway pivot for the accessory, in the drawing space. */
  accessoryPivot?: { x: number; y: number };
  face: FaceAnchor;
  defaultColor: AccentName;
};
