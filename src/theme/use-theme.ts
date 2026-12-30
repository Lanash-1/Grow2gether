import { useColorScheme, useWindowDimensions } from 'react-native';

import { darkTheme, layout, lightTheme, type Theme } from './tokens';

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? darkTheme : lightTheme;
}

/** True when the window is wide enough for the sidebar layout. */
export function useIsWide(): boolean {
  return useWindowDimensions().width >= layout.wideBreakpoint;
}
