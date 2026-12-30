import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { localDateIn, msUntilNextDay, type LocalDate } from '@/lib/dates';

/**
 * Today's date in `timezone`. It moves on at local midnight and is rechecked
 * whenever the app comes back to the foreground, since timers do not run
 * while it is in the background.
 */
export function useToday(timezone: string): LocalDate {
  const [today, setToday] = useState(() => localDateIn(timezone));

  useEffect(() => {
    const refresh = () => setToday(localDateIn(timezone));
    refresh();

    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(() => {
        refresh();
        schedule();
      }, msUntilNextDay(timezone) + 500);
    };
    schedule();

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [timezone]);

  return today;
}
