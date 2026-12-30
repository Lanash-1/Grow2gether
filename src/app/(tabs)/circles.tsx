import { Users } from 'lucide-react-native';

import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { useTheme } from '@/theme/use-theme';

export default function CirclesScreen() {
  const theme = useTheme();
  return (
    <Screen title="Circles" subtitle="The people you grow with.">
      <EmptyState
        tone="sky"
        icon={<Users size={30} color={theme.onAccent} strokeWidth={2.5} />}
        title="No circles yet"
        body="Create a circle or join one with an invite link, a code or a QR scan."
      />
    </Screen>
  );
}
