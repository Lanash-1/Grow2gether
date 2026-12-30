import { useLocalSearchParams } from 'expo-router';

import { HabitDetailView } from '@/features/habits/habit-detail';

export default function HabitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <HabitDetailView habitId={id} back="/habits" />;
}
