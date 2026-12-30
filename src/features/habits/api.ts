import { useMutation, useQuery } from '@tanstack/react-query';

import type { Database, Tables } from '@/lib/database.types';
import { addDays, weekStart, type LocalDate } from '@/lib/dates';
import { queryClient } from '@/lib/query';
import { getSupabase } from '@/lib/supabase';
import { refreshXp } from '@/features/xp/api';
import type { AccentName } from '@/theme/tokens';

export type Habit = Tables<'habits'>;
export type Checkin = Tables<'checkins'>;

export type HabitStats = Tables<'habit_stats'>;

/** A habit with the circles it is shared with, its recent check-ins and its streak totals. */
export type HabitWithProgress = Habit & {
  shares: { circle_id: string }[];
  checkins: Checkin[];
  stats: HabitStats | null;
};

/** One of the signed-in person's habits. */
export type MyHabit = HabitWithProgress;

export const habitsKey = ['habits'] as const;
const mineKey = [...habitsKey, 'mine'] as const;

const PROGRESS = '*, shares:habit_shares (circle_id), checkins (*), stats:habit_stats (*)';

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
        .select(PROGRESS)
        .eq('owner_id', userId!)
        .gte('checkins.local_date', since)
        .order('created_at');
      if (error) throw error;
      return data;
    },
  });
}

/**
 * Every active habit shared with a circle the signed-in person is in, their
 * own included, with check-ins recent enough to judge today and yesterday in
 * any member's timezone. `shares` lists only circles the person is in.
 */
export function useSharedHabits(today: LocalDate) {
  // Another member's today can be a day behind, and their week began up to six days before that.
  const since = addDays(today, -9);
  return useQuery({
    queryKey: [...habitsKey, 'shared', since],
    queryFn: async (): Promise<HabitWithProgress[]> => {
      const { data, error } = await getSupabase()
        .from('habits')
        .select('*, shares:habit_shares!inner (circle_id), checkins (*), stats:habit_stats (*)')
        .is('archived_at', null)
        .gte('checkins.local_date', since)
        .order('created_at');
      if (error) throw error;
      return data;
    },
  });
}

/** What a habit's page shows of its owner. */
export type HabitOwner = Pick<
  Tables<'profiles'>,
  'id' | 'display_name' | 'character_kind' | 'character_name' | 'character_color' | 'timezone'
>;

export type HabitDetail = HabitWithProgress & { owner: HabitOwner };

/**
 * One habit with its owner and its check-ins from `since` on, newest first.
 * Resolves to null if the habit does not exist or is not shared with the person.
 */
export function useHabitDetail(habitId: string | undefined, since: LocalDate) {
  return useQuery({
    queryKey: [...habitsKey, 'detail', habitId, since],
    enabled: !!habitId,
    queryFn: async (): Promise<HabitDetail | null> => {
      const { data, error } = await getSupabase()
        .from('habits')
        .select(
          `${PROGRESS}, owner:profiles!habits_owner_id_fkey (
            id, display_name, character_kind, character_name, character_color, timezone
          )`,
        )
        .eq('id', habitId!)
        .gte('checkins.local_date', since)
        .order('local_date', { referencedTable: 'checkins', ascending: false })
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

function refreshHabits() {
  // Checking in, undoing and changing what is planned all move XP.
  refreshXp();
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
