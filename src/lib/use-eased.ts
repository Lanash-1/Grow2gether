import { useEffect } from 'react';
import { Easing, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

/**
 * A value that glides to wherever `target` moves instead of jumping there,
 * for fills that should be seen to grow. It starts at the target, so nothing
 * animates when a screen opens.
 */
export function useEased(target: number, duration = 500): SharedValue<number> {
  const shown = useSharedValue(target);
  useEffect(() => {
    shown.set(withTiming(target, { duration, easing: Easing.out(Easing.cubic) }));
  }, [target, duration, shown]);
  return shown;
}
