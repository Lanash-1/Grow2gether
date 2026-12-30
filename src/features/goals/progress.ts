import { daysBetween, formatDate, type LocalDate } from '../../lib/dates.ts';

/** The parts of a goal that say how far along it is. */
export type GoalStanding = {
  kind: string;
  start_value: number | null;
  target_value: number | null;
  current_value: number | null;
  unit: string | null;
};

/** The part of a milestone that says whether it is done. */
export type MilestoneMark = { completed_at: string | null };

/** A number for display, without trailing zeros and with thousands separated: 8, 2.5, 12,500. */
export function formatNumber(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  const [whole, fraction] = String(Math.abs(rounded)).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${rounded < 0 ? '-' : ''}${grouped}${fraction ? `.${fraction}` : ''}`;
}

/** An amount with its unit, such as `42.5 km`. */
export function formatValue(value: number, unit: string | null): string {
  return unit ? `${formatNumber(value)} ${unit}` : formatNumber(value);
}

/**
 * How far along a goal is, from 0 to 1. A number counts from its start
 * toward its target, in whichever direction that is; a checklist counts the
 * milestones done.
 */
export function goalFraction(goal: GoalStanding, milestones: MilestoneMark[]): number {
  if (goal.kind !== 'numeric') {
    if (milestones.length === 0) return 0;
    return milestones.filter((milestone) => milestone.completed_at).length / milestones.length;
  }
  const start = goal.start_value ?? 0;
  const target = goal.target_value ?? 0;
  if (target === start) return 0;
  const fraction = ((goal.current_value ?? start) - start) / (target - start);
  return Math.min(1, Math.max(0, fraction));
}

/** Where a goal stands, in words: `42.5 of 100 km`, `75 kg, aiming for 72`, `2 of 5 milestones`. */
export function goalProgressLabel(goal: GoalStanding, milestones: MilestoneMark[]): string {
  if (goal.kind !== 'numeric') {
    const done = milestones.filter((milestone) => milestone.completed_at).length;
    return `${done} of ${milestones.length} ${milestones.length === 1 ? 'milestone' : 'milestones'}`;
  }
  const start = goal.start_value ?? 0;
  const target = goal.target_value ?? 0;
  const current = goal.current_value ?? start;
  // "Of" only reads right when counting up from nothing.
  return start === 0 && target > 0
    ? `${formatNumber(current)} of ${formatValue(target, goal.unit)}`
    : `${formatValue(current, goal.unit)}, aiming for ${formatNumber(target)}`;
}

/** How a deadline stands today, or null if there is none. */
export function deadlineLabel(deadline: LocalDate | null, today: LocalDate): string | null {
  if (!deadline) return null;
  const days = daysBetween(today, deadline);
  if (days > 60) return `Due ${formatDate(deadline)}`;
  if (days > 1) return `${days} days left`;
  if (days === 1) return 'Due tomorrow';
  if (days === 0) return 'Due today';
  return days === -1 ? '1 day overdue' : `${-days} days overdue`;
}
