import { useColorScheme, useWindowDimensions } from 'react-native';

import { darkTheme, layout, lightTheme, type Theme } from './tokens';

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? darkTheme : lightTheme;
}

/** True when the window is wide enough for the sidebar layout. */
export function useIsWide(): boolean {
  return useWindowDimensions().width >= layout.wideBreakpoint;
}

/** True when the window has room for a second column beside a screen's content. */
export function useIsRoomy(): boolean {
  return useWindowDimensions().width >= layout.roomyBreakpoint;
}
