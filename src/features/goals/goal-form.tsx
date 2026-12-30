import { ArrowUp, Plus, X } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { ColorSwatches } from '@/components/ui/color-swatches';
import { DateField } from '@/components/ui/date-field';
import { EmojiPicker } from '@/components/ui/emoji-picker';
import { IconButton } from '@/components/ui/icon-button';
import { Segmented } from '@/components/ui/segmented';
import { TextField } from '@/components/ui/text-field';
import { ShareField } from '@/features/circles/share-field';
import type { LocalDate } from '@/lib/dates';
import { palette, space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import type { GoalInput } from './api';
import { numberKeyboard } from './number-keyboard';
import { formatNumber } from './progress';

const EMOJI = [
  '🎯', '🏆', '🏃', '📚', '💰', '✈️', '🎓', '💪',
  '🏠', '🎸', '🧘', '🚀', '❤️', '🌱', '✍️', '🏔️',
  '🚴', '🏊', '🥗', '🎨', '💼', '🗣️', '🧠', '⭐',
];

const MAX_MILESTONES = 20;

export const NEW_GOAL: GoalInput = {
  title: '',
  emoji: EMOJI[0],
  color: 'sun',
  kind: 'numeric',
  startValue: 0,
  targetValue: null,
  unit: null,
  milestones: [],
  deadline: null,
  circleIds: [],
};

/** A milestone being edited. The key stays with it as the list is reordered. */
type Row = { key: string; id?: string; title: string };

let nextKey = 0;
const newRow = (title = '', id?: string): Row => ({ key: `row-${nextKey++}`, id, title });

/** A typed number, or null if the text is not one. */
function parse(text: string): number | null {
  const value = Number(text.trim().replace(',', '.'));
  return text.trim() !== '' && Number.isFinite(value) ? value : null;
}

export type GoalFormProps = {
  initial?: GoalInput;
  /** Editing an existing goal: its kind is settled. */
  editing?: boolean;
  /** The person's date today; a deadline cannot be before it. */
  today: LocalDate;
  submitLabel: string;
  busy?: boolean;
  error?: string | null;
  onSubmit: (input: GoalInput) => void;
};

/** Everything that defines a goal; used to create one and to edit one. */
export function GoalForm({
  initial = NEW_GOAL,
  editing,
  today,
  submitLabel,
  busy,
  error,
  onSubmit,
}: GoalFormProps) {
  const theme = useTheme();

  const [title, setTitle] = useState(initial.title);
  const [emoji, setEmoji] = useState(initial.emoji);
  const [color, setColor] = useState<AccentName>(initial.color);
  const [kind, setKind] = useState(initial.kind);
  const [start, setStart] = useState(String(initial.startValue ?? 0));
  const [target, setTarget] = useState(initial.targetValue === null ? '' : String(initial.targetValue));
  const [unit, setUnit] = useState(initial.unit ?? '');
  const [rows, setRows] = useState<Row[]>(() =>
    initial.milestones.length > 0
      ? initial.milestones.map((milestone) => newRow(milestone.title, milestone.id))
      : [newRow(), newRow()],
  );
  const [deadline, setDeadline] = useState(initial.deadline);
  const [circleIds, setCircleIds] = useState(initial.circleIds);

  const startNumber = parse(start);
  const targetNumber = parse(target);
  const numbersValid = startNumber !== null && targetNumber !== null && startNumber !== targetNumber;
  // Empty rows are ignored, so a spare one at the end does no harm.
  const milestones = rows.filter((row) => row.title.trim().length > 0);
  const valid = kind === 'numeric' ? numbersValid : milestones.length > 0;
  const canSubmit = title.trim().length > 0 && valid && !busy;

  function submit() {
    if (!canSubmit) return;
    onSubmit({
      title: title.trim(),
      emoji,
      color,
      kind,
      startValue: kind === 'numeric' ? startNumber : null,
      targetValue: kind === 'numeric' ? targetNumber : null,
      unit: kind === 'numeric' ? unit.trim() || null : null,
      milestones:
        kind === 'milestones' ? milestones.map(({ id, title: name }) => ({ id, title: name.trim() })) : [],
      deadline,
      circleIds,
    });
  }

  function moveUp(index: number) {
    const next = [...rows];
    [next[index - 1], next[index]] = [next[index], next[index - 1]];
    setRows(next);
  }

  return (
    <View style={styles.root}>
      <TextField
        label="What is the goal?"
        placeholder="Run a half marathon, Save for a trip..."
        value={title}
        onChangeText={setTitle}
        maxLength={80}
        autoCapitalize="sentences"
        returnKeyType="done"
      />

      <View style={styles.group}>
        <AppText variant="label">Emoji</AppText>
        <EmojiPicker options={EMOJI} value={emoji} onChange={setEmoji} />
      </View>

      <View style={styles.group}>
        <AppText variant="label">Color</AppText>
        <ColorSwatches value={color} onChange={setColor} />
      </View>

      <View style={styles.group}>
        {editing ? null : (
          <>
            <AppText variant="label">How do you measure it?</AppText>
            <Segmented
              value={kind}
              onChange={setKind}
              tone="sun"
              options={[
                { value: 'numeric', label: 'A number' },
                { value: 'milestones', label: 'Milestones' },
              ]}
            />
          </>
        )}

        {kind === 'numeric' ? (
          <>
            <View style={styles.pair}>
              <View style={styles.pairItem}>
                <TextField
                  label="Start"
                  placeholder="e.g. 0"
                  value={start}
                  onChangeText={setStart}
                  keyboardType={numberKeyboard}
                  maxLength={12}
                  error={start && startNumber === null ? 'Enter a number.' : undefined}
                />
              </View>
              <View style={styles.pairItem}>
                <TextField
                  label="Target"
                  placeholder="e.g. 100"
                  value={target}
                  onChangeText={setTarget}
                  keyboardType={numberKeyboard}
                  maxLength={12}
                  error={
                    target && targetNumber === null
                      ? 'Enter a number.'
                      : targetNumber !== null && targetNumber === startNumber
                        ? 'Has to differ from the start.'
                        : undefined
                  }
                />
              </View>
            </View>
            <TextField
              label="Unit (optional)"
              placeholder="e.g. km, books, kg"
              value={unit}
              onChangeText={setUnit}
              maxLength={16}
              autoCapitalize="none"
              hint={
                numbersValid
                  ? `From ${formatNumber(startNumber)} ${targetNumber > startNumber ? 'up' : 'down'} to ${formatNumber(targetNumber)}${unit.trim() ? ` ${unit.trim()}` : ''}.`
                  : 'The target can be below the start, for a number you want to bring down.'
              }
            />
          </>
        ) : (
          <View style={styles.group}>
            <AppText variant="label">Milestones, in order</AppText>
            {rows.map((row, index) => (
              <View key={row.key} style={styles.milestone}>
                <View style={styles.pairItem}>
                  <TextField
                    label={`Milestone ${index + 1}`}
                    placeholder={index === 0 ? 'The first step' : 'Then...'}
                    value={row.title}
                    onChangeText={(text) =>
                      setRows(rows.map((other) => (other === row ? { ...row, title: text } : other)))
                    }
                    maxLength={80}
                    autoCapitalize="sentences"
                  />
                </View>
                <View style={styles.milestoneButtons}>
                  <IconButton
                    label={`Move milestone ${index + 1} up`}
                    icon={<ArrowUp size={20} color={theme.text} strokeWidth={2.5} />}
                    disabled={index === 0}
                    onPress={() => moveUp(index)}
                  />
                  <IconButton
                    label={`Remove milestone ${index + 1}`}
                    icon={<X size={20} color={theme.text} strokeWidth={2.5} />}
                    disabled={rows.length === 1}
                    onPress={() => setRows(rows.filter((other) => other !== row))}
                  />
                </View>
              </View>
            ))}
            {rows.length < MAX_MILESTONES ? (
              <Button
                label="Add milestone"
                tone="plain"
                icon={<Plus size={18} color={theme.text} strokeWidth={2.5} />}
                onPress={() => setRows([...rows, newRow()])}
              />
            ) : null}
            {editing ? (
              <AppText variant="small" soft>
                Removing a milestone you already ticked off also removes its update.
              </AppText>
            ) : null}
          </View>
        )}
      </View>

      <DateField
        label="Deadline (optional)"
        value={deadline}
        onChange={setDeadline}
        placeholder="No deadline"
        min={today}
      />

      <View style={styles.group}>
        <AppText variant="label">Who can see it?</AppText>
        <ShareField
          value={circleIds}
          onChange={setCircleIds}
          what="goal"
          shared="Members of the chosen circles see this goal and your updates, notes and photos."
        />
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
  pair: {
    flexDirection: 'row',
    gap: space.md,
    marginTop: space.sm,
  },
  pairItem: {
    flex: 1,
  },
  milestone: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
  },
  milestoneButtons: {
    flexDirection: 'row',
    gap: space.xs,
    // Lines the buttons up with the field, below its label.
    marginTop: 30,
  },
});
