import { Target } from 'lucide-react-native';

import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { useTheme } from '@/theme/use-theme';

export default function GoalsScreen() {
  const theme = useTheme();
  return (
    <Screen title="Goals" subtitle="The bigger things you are working toward.">
      <EmptyState
        tone="sun"
        icon={<Target size={30} color={theme.onAccent} strokeWidth={2.5} />}
        title="No goals yet"
        body="Set a target with a number or a list of milestones, and track it over weeks or months."
      />
    </Screen>
  );
}
