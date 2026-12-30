import { X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { ColorSwatches } from '@/components/ui/color-swatches';
import { Segmented } from '@/components/ui/segmented';
import { Stepper } from '@/components/ui/stepper';
import { TextField } from '@/components/ui/text-field';
import { useCircles } from '@/features/circles/api';
import { CircleBadge } from '@/features/circles/circle-badge';
import { weekdayName } from '@/lib/dates';
import { border, palette, radius, space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import type { HabitInput } from './api';
import { describeSchedule } from './schedule';

const EMOJI = [
  '✅', '💧', '🏃', '📚', '🧘', '🥗', '💪', '🛌',
  '🚶', '🧹', '✍️', '🎸', '🦷', '💊', '🧠', '📵',
  '🚴', '🏊', '🌅', '🙏', '💰', '🍎', '🧑‍🍳', '🎨',
];

const WEEKDAY_FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const REMINDER_PRESETS = [
  { label: 'Morning', time: '07:00' },
  { label: 'Midday', time: '12:30' },
  { label: 'Evening', time: '18:00' },
  { label: 'Night', time: '21:00' },
];
const MAX_REMINDERS = 5;

export const NEW_HABIT: HabitInput = {
  title: '',
  emoji: EMOJI[0],
  color: 'leaf',
  kind: 'check',
  target: null,
  unit: null,
  scheduleType: 'daily',
  weekdays: null,
  timesPerWeek: null,
  reminderTimes: [],
  circleIds: [],
};

/** `7:5` or `07.05` as `07:05`; null if it is not a time of day. */
function parseTime(text: string): string | null {
  const match = text.trim().match(/^(\d{1,2})[:.](\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export type HabitFormProps = {
  initial?: HabitInput;
  submitLabel: string;
  busy?: boolean;
  error?: string | null;
  onSubmit: (input: HabitInput) => void;
};

/** Everything that defines a habit; used to create one and to edit one. */
export function HabitForm({ initial = NEW_HABIT, submitLabel, busy, error, onSubmit }: HabitFormProps) {
  const theme = useTheme();
  const { data: circles } = useCircles();

  const [title, setTitle] = useState(initial.title);
  const [emoji, setEmoji] = useState(initial.emoji);
  const [color, setColor] = useState<AccentName>(initial.color);
  const [kind, setKind] = useState(initial.kind);
  const [target, setTarget] = useState(initial.target ? String(initial.target) : '');
  const [unit, setUnit] = useState(initial.unit ?? '');
  const [scheduleType, setScheduleType] = useState(initial.scheduleType);
  const [weekdays, setWeekdays] = useState<number[]>(initial.weekdays ?? [1, 2, 3, 4, 5]);
  const [timesPerWeek, setTimesPerWeek] = useState(initial.timesPerWeek ?? 3);
  const [reminders, setReminders] = useState(initial.reminderTimes);
  const [customTime, setCustomTime] = useState('');
  const [circleIds, setCircleIds] = useState(initial.circleIds);

  const targetNumber = Number(target.replace(',', '.'));
  const targetValid = kind === 'check' || (Number.isFinite(targetNumber) && targetNumber > 0);
  const scheduleValid = scheduleType !== 'weekdays' || weekdays.length > 0;
  const canSubmit = title.trim().length > 0 && targetValid && scheduleValid && !busy;

  const parsedCustom = parseTime(customTime);
  const canAddReminder = reminders.length < MAX_REMINDERS;

  function toggle<T>(list: T[], item: T): T[] {
    return list.includes(item) ? list.filter((other) => other !== item) : [...list, item];
  }

  function addReminder(time: string) {
    if (!canAddReminder || reminders.includes(time)) return;
    setReminders([...reminders, time].sort());
  }

  function submit() {
    if (!canSubmit) return;
    onSubmit({
      title: title.trim(),
      emoji,
      color,
      kind,
      target: kind === 'count' ? targetNumber : null,
      unit: kind === 'count' ? unit.trim() || null : null,
      scheduleType,
      weekdays: scheduleType === 'weekdays' ? weekdays : null,
      timesPerWeek: scheduleType === 'weekly' ? timesPerWeek : null,
      reminderTimes: reminders,
      circleIds,
    });
  }

  return (
    <View style={styles.root}>
      <TextField
        label="What is the habit?"
        placeholder="Read 20 pages, Drink water, Morning run..."
        value={title}
        onChangeText={setTitle}
        maxLength={60}
        autoCapitalize="sentences"
        returnKeyType="done"
      />

      <View style={styles.group}>
        <AppText variant="label">Emoji</AppText>
        <View style={styles.wrap} accessibilityRole="radiogroup">
          {EMOJI.map((item) => {
            const selected = item === emoji;
            return (
              <Pressable
                key={item}
                accessibilityRole="radio"
                accessibilityLabel={item}
                accessibilityState={{ selected }}
                onPress={() => setEmoji(item)}
                style={[
                  styles.emoji,
                  {
                    backgroundColor: selected ? theme.surface : 'transparent',
                    borderColor: selected ? theme.text : 'transparent',
                  },
                ]}>
                <Text style={styles.emojiText} allowFontScaling={false}>
                  {item}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.group}>
        <AppText variant="label">Color</AppText>
        <ColorSwatches value={color} onChange={setColor} />
      </View>

      <View style={styles.group}>
        <AppText variant="label">How do you track it?</AppText>
        <Segmented
          value={kind}
          onChange={setKind}
          options={[
            { value: 'check', label: 'Done or not' },
            { value: 'count', label: 'Count an amount' },
          ]}
        />
        {kind === 'count' ? (
          <View style={styles.pair}>
            <View style={styles.pairItem}>
              <TextField
                label="Daily target"
                placeholder="e.g. 8"
                value={target}
                onChangeText={setTarget}
                keyboardType="decimal-pad"
                maxLength={8}
                error={target && !targetValid ? 'Enter a number above zero.' : undefined}
              />
            </View>
            <View style={styles.pairItem}>
              <TextField
                label="Unit"
                placeholder="e.g. glasses"
                value={unit}
                onChangeText={setUnit}
                maxLength={16}
                autoCapitalize="none"
              />
            </View>
          </View>
        ) : null}
      </View>

      <View style={styles.group}>
        <AppText variant="label">How often?</AppText>
        <Segmented
          value={scheduleType}
          onChange={setScheduleType}
          tone="sky"
          options={[
            { value: 'daily', label: 'Every day' },
            { value: 'weekdays', label: 'Set days' },
            { value: 'weekly', label: 'Per week' },
          ]}
        />
        {scheduleType === 'weekdays' ? (
          <>
            <View style={styles.wrap}>
              {[1, 2, 3, 4, 5, 6, 7].map((day) => (
                <Chip
                  key={day}
                  label={weekdayName(day)}
                  accessibilityLabel={WEEKDAY_FULL[day - 1]}
                  tone="sky"
                  selected={weekdays.includes(day)}
                  onPress={() => setWeekdays(toggle(weekdays, day))}
                />
              ))}
            </View>
            {!scheduleValid ? (
              <AppText variant="small" color={palette.coralDeep}>
                Pick at least one day.
              </AppText>
            ) : null}
          </>
        ) : null}
        {scheduleType === 'weekly' ? (
          <View style={styles.group}>
            <Stepper
              label="times per week"
              value={timesPerWeek}
              min={1}
              max={6}
              onChange={setTimesPerWeek}
              display={describeSchedule({
                schedule_type: 'weekly',
                weekdays: null,
                times_per_week: timesPerWeek,
                start_date: '',
                archived_at: null,
              })}
            />
            <AppText variant="small" soft center>
              Any days you like. The week runs Monday to Sunday.
            </AppText>
          </View>
        ) : null}
      </View>

      <View style={styles.group}>
        <AppText variant="label">Reminders</AppText>
        {reminders.length > 0 ? (
          <View style={styles.wrap}>
            {reminders.map((time) => (
              <Pressable
                key={time}
                accessibilityRole="button"
                accessibilityLabel={`Remove the ${time} reminder`}
                onPress={() => setReminders(reminders.filter((other) => other !== time))}
                style={[
                  styles.reminder,
                  { backgroundColor: palette.sun, borderColor: theme.outline },
                ]}>
                <AppText variant="label" color={theme.onAccent}>
                  {time}
                </AppText>
                <X size={16} color={theme.onAccent} strokeWidth={3} />
              </Pressable>
            ))}
          </View>
        ) : (
          <AppText variant="small" soft>
            No reminders. Add a time and we will nudge you if the habit is still open.
          </AppText>
        )}
        {canAddReminder ? (
          <>
            <View style={styles.wrap}>
              {REMINDER_PRESETS.filter((preset) => !reminders.includes(preset.time)).map((preset) => (
                <Chip
                  key={preset.time}
                  label={`${preset.label} ${preset.time}`}
                  tone="sun"
                  selected={false}
                  onPress={() => addReminder(preset.time)}
                />
              ))}
            </View>
            <View style={styles.customTime}>
              <View style={styles.pairItem}>
                <TextField
                  label="Another time"
                  placeholder="e.g. 06:45"
                  value={customTime}
                  onChangeText={setCustomTime}
                  keyboardType="numbers-and-punctuation"
                  maxLength={5}
                  hint="24-hour clock, such as 06:45 or 19:30."
                  error={customTime && !parsedCustom ? 'Use hours and minutes, like 19:30.' : undefined}
                />
              </View>
              <View style={styles.customTimeButton}>
                <Button
                  label="Add"
                  tone="sun"
                  disabled={!parsedCustom}
                  onPress={() => {
                    if (!parsedCustom) return;
                    addReminder(parsedCustom);
                    setCustomTime('');
                  }}
                />
              </View>
            </View>
          </>
        ) : null}
      </View>

      <View style={styles.group}>
        <AppText variant="label">Who can see it?</AppText>
        {circles && circles.length > 0 ? (
          <>
            <View style={styles.circles}>
              {circles.map((circle) => {
                const selected = circleIds.includes(circle.id);
                return (
                  <Pressable
                    key={circle.id}
                    accessibilityRole="checkbox"
                    accessibilityLabel={`Share with ${circle.name}`}
                    accessibilityState={{ checked: selected }}
                    onPress={() => setCircleIds(toggle(circleIds, circle.id))}>
                    <Card flat>
                      <View style={styles.circleRow}>
                        <CircleBadge emoji={circle.emoji} color={circle.color} size={40} />
                        <AppText variant="bodyBold" numberOfLines={1} style={styles.circleName}>
                          {circle.name}
                        </AppText>
                        <View
                          style={[
                            styles.checkbox,
                            {
                              borderColor: theme.outline,
                              backgroundColor: selected ? palette.leaf : theme.surfaceAlt,
                            },
                          ]}>
                          {selected ? (
                            <AppText variant="label" color={theme.onAccent}>
                              ✓
                            </AppText>
                          ) : null}
                        </View>
                      </View>
                    </Card>
                  </Pressable>
                );
              })}
            </View>
            <AppText variant="small" soft>
              {circleIds.length === 0
                ? 'Private: only you see this habit.'
                : 'Members of the chosen circles see this habit, its check-ins, notes and photos.'}
            </AppText>
          </>
        ) : (
          <AppText variant="small" soft>
            Only you, for now. Once you are in a circle you can share habits with it.
          </AppText>
        )}
      </View>

      {error ? (
        <AppText variant="small" center color={palette.coralDeep} accessibilityRole="alert">
          {error}
        </AppText>
      ) : null}

      <Button label={submitLabel} size="lg" block disabled={!canSubmit} onPress={submit} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: space.xl,
  },
  group: {
    gap: space.sm,
  },
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  emoji: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: border.width,
  },
  emojiText: {
    fontSize: 24,
    lineHeight: 32,
  },
  pair: {
    flexDirection: 'row',
    gap: space.md,
    marginTop: space.sm,
  },
  pairItem: {
    flex: 1,
  },
  reminder: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: 40,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: border.width,
  },
  customTime: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
  },
  customTimeButton: {
    // Lines the button up with the field, below its label.
    marginTop: 26,
  },
  circles: {
    gap: space.sm,
  },
  circleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  circleName: {
    flex: 1,
  },
  checkbox: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: border.width,
  },
});
