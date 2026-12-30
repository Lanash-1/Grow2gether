import { useRouter } from 'expo-router';

import { Screen } from '@/components/ui/screen';
import { useCreateCircle } from '@/features/circles/api';
import { CircleForm } from '@/features/circles/circle-form';
import { messageOf } from '@/lib/errors';

export default function NewCircleScreen() {
  const router = useRouter();
  const createCircle = useCreateCircle();

  return (
    <Screen title="New circle" subtitle="A private group of up to 12 people." back="/circles">
      <CircleForm
        submitLabel={createCircle.isPending ? 'Creating...' : 'Create circle'}
        busy={createCircle.isPending}
        error={createCircle.isError ? messageOf(createCircle.error) : null}
        onSubmit={(details) =>
          createCircle.mutate(details, {
            // Straight to the invite screen: a circle of one is not much of a circle.
            onSuccess: (circle) => router.replace(`/circles/${circle.id}/invite`),
          })
        }
      />
    </Screen>
  );
}
