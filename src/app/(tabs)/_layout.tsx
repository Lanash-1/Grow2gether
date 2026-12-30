import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import AppTabs from '@/components/app-tabs';
import { Celebrations } from '@/features/celebrations/celebrations';
import { usePendingInvite } from '@/features/circles/invite';
import { LiveUpdates } from '@/features/live/live-updates';
import { PushSetup } from '@/features/notifications/push';

export default function TabsLayout() {
  const router = useRouter();
  const pendingInvite = usePendingInvite((state) => state.code);

  // An invite opened before sign-in is picked up again once the person is in.
  useEffect(() => {
    if (pendingInvite) router.push(`/join/${pendingInvite}`);
  }, [pendingInvite, router]);

  return (
    <>
      <LiveUpdates />
      <PushSetup />
      <AppTabs />
      <Celebrations />
    </>
  );
}
