import type { CharacterDef, CharacterKind } from '../types';
import { cap } from './cap';
import { drop } from './drop';
import { ember } from './ember';
import { nova } from './nova';
import { pebble } from './pebble';
import { puff } from './puff';
import { spike } from './spike';
import { sprout } from './sprout';

export const CHARACTERS: Record<CharacterKind, CharacterDef> = {
  sprout,
  pebble,
  ember,
  drop,
  puff,
  spike,
  cap,
  nova,
};
