import { useMutation, useQuery } from '@tanstack/react-query';

import type { Database, Tables } from '@/lib/database.types';
import { addDays, weekStart, type LocalDate } from '@/lib/dates';
import { queryClient } from '@/lib/query';
import { getSupabase } from '@/lib/supabase';
import type { AccentName } from '@/theme/tokens';

export type Habit = Tables<'habits'>;
export type Checkin = Tables<'checkins'>;

/** One of the signed-in person's habits, with its shares and recent check-ins. */
export type MyHabit = Habit & {
  shares: { circle_id: string }[];
  checkins: Checkin[];
};

export const habitsKey = ['habits'] as const;
const mineKey = [...habitsKey, 'mine'] as const;

/**
 * The signed-in person's habits, archived ones included, each with its recent
 * check-ins: everything from the start of yesterday's week, which is what
 * the Today screen needs to judge weekly habits and offer a catch-up.
 */
export function useMyHabits(userId: string | undefined, today: LocalDate) {
  const since = weekStart(addDays(today, -1));
  return useQuery({
    queryKey: [...mineKey, userId, since],
    enabled: !!userId,
    queryFn: async (): Promise<MyHabit[]> => {
      const { data, error } = await getSupabase()
        .from('habits')
        .select('*, shares:habit_shares (circle_id), checkins (*)')
        .eq('owner_id', userId!)
        .gte('checkins.local_date', since)
        .order('created_at');
      if (error) throw error;
      return data;
    },
  });
}

function refreshHabits() {
  return queryClient.invalidateQueries({ queryKey: habitsKey });
}

export type HabitInput = {
  title: string;
  emoji: string;
  color: AccentName;
  kind: 'check' | 'count';
  /** Count habits: the amount that completes a day. */
  target: number | null;
  unit: string | null;
  scheduleType: 'daily' | 'weekdays' | 'weekly';
  /** ISO weekdays, for the `weekdays` schedule. */
  weekdays: number[] | null;
  /** For the `weekly` schedule. */
  timesPerWeek: number | null;
  /** Local times as `HH:MM`. */
  reminderTimes: string[];
  circleIds: string[];
};

/** A stored habit in the shape the habit form edits. */
export function toHabitInput(habit: MyHabit): HabitInput {
  return {
    title: habit.title,
    emoji: habit.emoji,
    color: habit.color as AccentName,
    kind: habit.kind === 'count' ? 'count' : 'check',
    target: habit.target,
    unit: habit.unit,
    scheduleType:
      habit.schedule_type === 'weekdays' || habit.schedule_type === 'weekly'
        ? habit.schedule_type
        : 'daily',
    weekdays: habit.weekdays,
    timesPerWeek: habit.times_per_week,
    // Stored as HH:MM:SS.
    reminderTimes: habit.reminder_times.map((time) => time.slice(0, 5)),
    circleIds: habit.shares.map((share) => share.circle_id),
  };
}

type HabitArgs = Database['public']['Functions']['create_habit']['Args'];

function toArgs(input: HabitInput): HabitArgs {
  const args = {
    p_title: input.title,
    p_emoji: input.emoji,
    p_color: input.color,
    p_kind: input.kind,
    p_target: input.kind === 'count' ? input.target : null,
    p_unit: input.kind === 'count' ? input.unit : null,
    p_schedule_type: input.scheduleType,
    p_weekdays: input.scheduleType === 'weekdays' ? input.weekdays : null,
    p_times_per_week: input.scheduleType === 'weekly' ? input.timesPerWeek : null,
    p_reminder_times: input.reminderTimes,
    p_circle_ids: input.circleIds,
  };
  // The generated types leave out that these arguments accept null.
  return args as HabitArgs;
}

/** Creates a habit, or saves changes to the one with `habitId`. */
export function useSaveHabit(habitId?: string) {
  return useMutation({
    mutationFn: async (input: HabitInput): Promise<Habit> => {
      const supabase = getSupabase();
      const { data, error } = habitId
        ? await supabase.rpc('update_habit', { p_habit_id: habitId, ...toArgs(input) })
        : await supabase.rpc('create_habit', toArgs(input));
      if (error) throw error;
      return data;
    },
    onSuccess: refreshHabits,
  });
}

export function useSetHabitArchived() {
  return useMutation({
    mutationFn: async (input: { habitId: string; archived: boolean }): Promise<Habit> => {
      const { data, error } = await getSupabase().rpc('set_habit_archived', {
        p_habit_id: input.habitId,
        p_archived: input.archived,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: refreshHabits,
  });
}

export type CheckInInput = {
  habit: Habit;
  date: LocalDate;
  /** Count habits: the amount so far for the day. */
  value?: number;
  note?: string | null;
  photoPath?: string | null;
};

/**
 * Check-ins and undos are sent one at a time, in the order they were tapped,
 * so quick taps on a count habit cannot overtake each other on the way.
 */
const checkInScope = { id: 'check-in' };

type Snapshot = [readonly unknown[], MyHabit[] | undefined][];

/** Applies a change to every cached list of the person's habits; returns what was there. */
async function editCachedHabits(edit: (habits: MyHabit[]) => MyHabit[]): Promise<Snapshot> {
  await queryClient.cancelQueries({ queryKey: mineKey });
  const snapshot = queryClient.getQueriesData<MyHabit[]>({ queryKey: mineKey });
  queryClient.setQueriesData<MyHabit[]>({ queryKey: mineKey }, (habits) => habits && edit(habits));
  return snapshot;
}

function restore(snapshot: Snapshot | undefined) {
  snapshot?.forEach(([key, data]) => queryClient.setQueryData(key, data));
}

/**
 * Records a habit for a date. The screen updates at once and is corrected if
 * the server refuses.
 */
export function useCheckIn(today: LocalDate) {
  return useMutation({
    scope: checkInScope,
    mutationFn: async ({ habit, date, value, note, photoPath }: CheckInInput): Promise<Checkin> => {
      const { data, error } = await getSupabase().rpc('check_in', {
        p_habit_id: habit.id,
        p_date: date,
        p_value: habit.kind === 'count' ? value : undefined,
        p_note: note ?? undefined,
        p_photo_path: photoPath ?? undefined,
      });
      if (error) throw error;
      return data;
    },
    onMutate: ({ habit, date, value, note, photoPath }) =>
      editCachedHabits((habits) =>
        habits.map((cached) => {
          if (cached.id !== habit.id) return cached;
          const existing = cached.checkins.find((c) => c.local_date === date);
          const amount = habit.kind === 'count' ? (value ?? 0) : 1;
          const now = new Date().toISOString();
          const checkin: Checkin = {
            id: existing?.id ?? `pending-${date}`,
            habit_id: habit.id,
            user_id: habit.owner_id,
            local_date: date,
            value: amount,
            completed: habit.kind === 'check' || amount >= (habit.target ?? 0),
            note: note?.trim() || null,
            photo_path: photoPath ?? null,
            backfilled: existing?.backfilled ?? date < today,
            created_at: existing?.created_at ?? now,
            updated_at: now,
          };
          return {
            ...cached,
            checkins: [...cached.checkins.filter((c) => c.local_date !== date), checkin],
          };
        }),
      ),
    onError: (_error, _input, snapshot) => restore(snapshot),
    onSettled: refreshHabits,
  });
}

/** Takes back a check-in made today. */
export function useUndoCheckIn() {
  return useMutation({
    scope: checkInScope,
    mutationFn: async (input: { habitId: string; date: LocalDate }): Promise<void> => {
      const { error } = await getSupabase().rpc('undo_check_in', {
        p_habit_id: input.habitId,
        p_date: input.date,
      });
      if (error) throw error;
    },
    onMutate: ({ habitId, date }) =>
      editCachedHabits((habits) =>
        habits.map((cached) =>
          cached.id === habitId
            ? { ...cached, checkins: cached.checkins.filter((c) => c.local_date !== date) }
            : cached,
        ),
      ),
    onError: (_error, _input, snapshot) => restore(snapshot),
    onSettled: refreshHabits,
  });
}
