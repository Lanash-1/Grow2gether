import { useLocalSearchParams } from 'expo-router';

import { HabitDetailView } from '@/features/habits/habit-detail';

/** A habit shared with a circle, opened from that circle's board. */
export default function CircleHabitScreen() {
  const { id, habitId } = useLocalSearchParams<{ id: string; habitId: string }>();
  return <HabitDetailView habitId={habitId} back={`/circles/${id}`} />;
}
