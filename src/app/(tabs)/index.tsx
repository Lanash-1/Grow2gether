import { CalendarCheck } from 'lucide-react-native';

import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { useTheme } from '@/theme/use-theme';

export default function TodayScreen() {
  const theme = useTheme();
  return (
    <Screen title="Today" subtitle="Your habits for today, and how your circles are doing.">
      <EmptyState
        tone="leaf"
        icon={<CalendarCheck size={30} color={theme.onAccent} strokeWidth={2.5} />}
        title="No habits yet"
        body="Habits you add will show up here each day they are due, ready to check off."
      />
    </Screen>
  );
}
