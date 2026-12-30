import { Smile } from 'lucide-react-native';

import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { useTheme } from '@/theme/use-theme';

export default function MeScreen() {
  const theme = useTheme();
  return (
    <Screen title="Me" subtitle="Your character, your level and your settings.">
      <EmptyState
        tone="grape"
        icon={<Smile size={30} color={theme.onAccent} strokeWidth={2.5} />}
        title="Not signed in"
        body="Sign in to pick a character, give it a name and start earning XP."
      />
    </Screen>
  );
}
