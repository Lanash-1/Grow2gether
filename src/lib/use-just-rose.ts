import { useEffect, useState } from 'react';

/**
 * True for a short while after `count` goes up, for a reaction that should
 * pass: a buddy hopping after a check-in, or cheering after a nudge.
 *
 * Null means the count is not known yet, so a count that first arrives with
 * a value is not taken for a rise.
 */
export function useJustRose(count: number | null, forMs = 2600): boolean {
  const [seen, setSeen] = useState(count);
  const [risen, setRisen] = useState(false);

  // Compared while rendering, so the reaction starts in the same pass as
  // the change that caused it.
  if (count !== seen) {
    setSeen(count);
    if (count !== null && seen !== null && count > seen) setRisen(true);
  }

  useEffect(() => {
    if (!risen) return;
    const timer = setTimeout(() => setRisen(false), forMs);
    return () => clearTimeout(timer);
  }, [risen, forMs]);

  return risen;
}
