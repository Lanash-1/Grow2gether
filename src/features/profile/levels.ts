/** Levels a person climbs through as they earn XP, lowest first. */
export const LEVELS = [
  { title: 'Seed', minXp: 0 },
  { title: 'Sprout', minXp: 100 },
  { title: 'Sapling', minXp: 400 },
  { title: 'Tree', minXp: 1200 },
  { title: 'Grove', minXp: 3000 },
  { title: 'Forest', minXp: 7000 },
] as const;

export type LevelInfo = {
  /** 1-based level number. */
  level: number;
  title: string;
  /** XP still needed for the next level, or null at the top level. */
  xpToNext: number | null;
  /** Progress through the current level, from 0 to 1. */
  progress: number;
};

export function levelForXp(xp: number): LevelInfo {
  let index = 0;
  for (let i = 0; i < LEVELS.length; i++) {
    if (xp >= LEVELS[i].minXp) index = i;
  }
  const current = LEVELS[index];
  const next = index + 1 < LEVELS.length ? LEVELS[index + 1] : undefined;
  if (!next) {
    return { level: index + 1, title: current.title, xpToNext: null, progress: 1 };
  }
  return {
    level: index + 1,
    title: current.title,
    xpToNext: next.minXp - xp,
    progress: (xp - current.minXp) / (next.minXp - current.minXp),
  };
}
