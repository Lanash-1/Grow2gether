import { Link } from 'expo-router';
import { Users } from 'lucide-react-native';

import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { useTheme } from '@/theme/use-theme';

/** Shown for a circle the person is not in: deleted, left, or removed from. */
export function CircleUnavailable() {
  const theme = useTheme();
  return (
    <Screen title="Circle" back="/circles">
      <EmptyState
        tone="sky"
        icon={<Users size={30} color={theme.onAccent} strokeWidth={2.5} />}
        title="This circle is not available"
        body="It may have been deleted, or you are no longer a member."
        action={
          <Link href="/circles" asChild>
            <Button label="Back to circles" />
          </Link>
        }
      />
    </Screen>
  );
}
