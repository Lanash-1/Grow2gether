import { focusManager, QueryClient } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';

export const queryClient = new QueryClient({
  defaultOptions: {
    // Without a connection, queries wait and keep showing what they have.
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
    // A change is sent at once or fails at once, so a form never hangs
    // waiting for a connection. Check-ins alone are queued instead.
    mutations: {
      networkMode: 'always',
    },
  },
});

// Browsers tell TanStack Query when the tab regains focus; on native the app
// state does. Stale queries refetch when the person comes back to the app.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    focusManager.setFocused(state === 'active');
  });
}
