import { useLocalSearchParams, type Href } from 'expo-router';

import { HabitDetailView } from '@/features/habits/habit-detail';

/**
 * A habit shared with a circle, opened from that circle's board or, with
 * `person`, from its owner's profile, which is then where "back" leads.
 */
export default function CircleHabitScreen() {
  const { id, habitId, person } = useLocalSearchParams<{
    id: string;
    habitId: string;
    person?: string;
  }>();
  const back: Href = person
    ? { pathname: '/circles/[id]/people/[userId]', params: { id, userId: person } }
    : `/circles/${id}`;
  return <HabitDetailView habitId={habitId} back={back} />;
}
