import { useIsFocused } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

const APP = 'Grow2gether';

/**
 * Names the browser tab after the screen in view, so tabs, history and
 * screen readers say where the person is. Does nothing in the apps.
 */
export function usePageTitle(title: string | undefined) {
  // Screens stay mounted under the one in view; only that one names the tab.
  const focused = useIsFocused();
  useEffect(() => {
    if (Platform.OS !== 'web' || !focused) return;
    document.title = title ? `${title} · ${APP}` : APP;
  }, [focused, title]);
}
