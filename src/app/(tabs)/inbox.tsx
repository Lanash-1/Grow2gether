import { Bell } from 'lucide-react-native';

import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { useTheme } from '@/theme/use-theme';

export default function InboxScreen() {
  const theme = useTheme();
  return (
    <Screen title="Inbox" subtitle="Nudges, cheers and recaps from your circles.">
      <EmptyState
        tone="coral"
        icon={<Bell size={30} color={theme.onAccent} strokeWidth={2.5} />}
        title="Nothing new"
        body="When someone nudges you or reacts to a check-in, it lands here."
      />
    </Screen>
  );
}
