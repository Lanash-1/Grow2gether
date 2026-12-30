import { useRouter } from 'expo-router';

import { Screen } from '@/components/ui/screen';
import { QrScanner } from '@/features/circles/qr-scanner';

export default function ScanInviteScreen() {
  const router = useRouter();
  return (
    <Screen title="Scan an invite" back="/circles/join">
      <QrScanner onCode={(code) => router.replace(`/join/${code}`)} />
    </Screen>
  );
}
