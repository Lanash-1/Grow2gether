import { useMutation, useQuery } from '@tanstack/react-query';

// Browsers get their own push path later; until then the inbox is the only
// place notifications show up on the web. Same exports as push.ts.

export type PushStatus = 'on' | 'off' | 'blocked' | 'unavailable';

export function usePushStatus() {
  return useQuery({
    queryKey: ['push-status'],
    queryFn: async (): Promise<PushStatus> => 'unavailable',
    staleTime: Infinity,
  });
}

export function useTurnOnPush() {
  return useMutation({ mutationFn: async (): Promise<PushStatus> => 'unavailable' });
}

export async function forgetPush(): Promise<void> {}

export function PushSetup() {
  return null;
}
