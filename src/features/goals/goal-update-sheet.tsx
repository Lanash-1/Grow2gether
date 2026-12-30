import { Minus, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Sheet } from '@/components/ui/sheet';
import { TextField } from '@/components/ui/text-field';
import { PhotoField, type Photo } from '@/features/habits/photo-field';
import { removePhoto, uploadGoalPhoto } from '@/features/habits/photos';
import { formatAmount } from '@/features/habits/schedule';
import { messageOf } from '@/lib/errors';
import { accents, border, fonts, palette, radius, space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import { useLogGoalProgress, useSetMilestoneDone, type Goal, type GoalMilestone } from './api';
import { numberKeyboard } from './number-keyboard';
import { formatNumber, formatValue } from './progress';

/** What the sheet is recording: a new number, or a milestone being ticked off. */
export type GoalUpdateTarget = { goal: Goal; milestone?: GoalMilestone };

export type GoalUpdateSheetProps = {
  /** Null keeps the sheet closed. */
  target: GoalUpdateTarget | null;
  onClose: () => void;
};

/** Records progress on a goal, with an optional note and photo. */
export function GoalUpdateSheet({ target, onClose }: GoalUpdateSheetProps) {
  return (
    <Sheet visible={target !== null} onClose={onClose}>
      {target ? (
        // Keyed so the fields start fresh each time.
        <SheetBody
          key={target.milestone?.id ?? target.goal.id}
          goal={target.goal}
          milestone={target.milestone}
          onClose={onClose}
        />
      ) : null}
    </Sheet>
  );
}

function SheetBody({
  goal,
  milestone,
  onClose,
}: {
  goal: Goal;
  milestone?: GoalMilestone;
  onClose: () => void;
}) {
  const theme = useTheme();
  const accent = accents[goal.color as AccentName] ?? accents.sun;
  const current = goal.current_value ?? 0;
  const target = goal.target_value ?? 0;

  const [amount, setAmount] = useState(formatAmount(current));
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<Photo>({ kind: 'none' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const logProgress = useLogGoalProgress();
  const setDone = useSetMilestoneDone();

  const amountNumber = Number(amount.trim().replace(',', '.'));
  const amountValid = !!milestone || (amount.trim() !== '' && Number.isFinite(amountNumber));
  // The same number again is worth saving only with something to say about it.
  const changed =
    !!milestone || amountNumber !== current || note.trim() !== '' || photo.kind !== 'none';

  function step(by: number) {
    const from = Number.isFinite(amountNumber) ? amountNumber : current;
    setAmount(formatAmount(from + by));
  }

  async function save() {
    if (!amountValid || !changed || busy) return;
    setBusy(true);
    setError(null);
    let uploaded: string | null = null;
    try {
      if (photo.kind === 'picked') {
        uploaded = await uploadGoalPhoto(goal.owner_id, goal.id, photo.uri);
      }
      if (milestone) {
        await setDone.mutateAsync({
          milestoneId: milestone.id,
          done: true,
          note,
          photoPath: uploaded,
        });
      } else {
        await logProgress.mutateAsync({
          goalId: goal.id,
          value: amountNumber,
          note,
          photoPath: uploaded,
        });
      }
      onClose();
    } catch (e) {
      if (uploaded) void removePhoto(uploaded);
      setBusy(false);
      setError(messageOf(e, 'Could not save your update. Check your connection and try again.'));
    }
  }

  return (
    <>
      <View style={styles.header}>
        <View style={[styles.badge, { backgroundColor: accent.face, borderColor: theme.outline }]}>
          <Text style={styles.emoji} allowFontScaling={false}>
            {goal.emoji}
          </Text>
        </View>
        <View style={styles.headerText}>
          <AppText variant="heading" numberOfLines={2} accessibilityRole="header">
            {milestone ? milestone.title : goal.title}
          </AppText>
          <AppText variant="small" soft numberOfLines={2}>
            {milestone
              ? `A milestone of ${goal.title}`
              : `Now ${formatValue(current, goal.unit)} · target ${formatNumber(target)}`}
          </AppText>
        </View>
      </View>

      {milestone ? null : (
        <View style={styles.group}>
          <AppText variant="label">Where are you now?</AppText>
          <View style={styles.amountRow}>
            <IconButton
              label="Decrease the number"
              icon={<Minus size={22} color={theme.text} strokeWidth={2.5} />}
              onPress={() => step(-1)}
            />
            <TextInput
              accessibilityLabel={goal.unit ? `Where you are now, in ${goal.unit}` : 'Where you are now'}
              value={amount}
              onChangeText={setAmount}
              placeholder="0"
              placeholderTextColor={theme.textSoft}
              keyboardType={numberKeyboard}
              maxLength={12}
              selectTextOnFocus
              style={[
                styles.amount,
                { color: theme.text, backgroundColor: theme.surface, borderColor: theme.outline },
              ]}
            />
            <IconButton
              label="Increase the number"
              icon={<Plus size={22} color={theme.text} strokeWidth={2.5} />}
              onPress={() => step(1)}
            />
          </View>
          {amount.trim() !== '' && !amountValid ? (
            <AppText variant="small" center color={palette.coralDeep}>
              Enter a number.
            </AppText>
          ) : null}
        </View>
      )}

      <TextField
        label="Note (optional)"
        placeholder="How is it going?"
        value={note}
        onChangeText={setNote}
        maxLength={280}
        multiline
        autoCapitalize="sentences"
      />

      <PhotoField photo={photo} onChange={setPhoto} onError={setError} attachedTo="this update" />

      {error ? (
        <AppText variant="small" center color={palette.coralDeep} accessibilityRole="alert">
          {error}
        </AppText>
      ) : null}

      <View style={styles.actions}>
        <Button
          label={busy ? 'Saving...' : milestone ? 'Mark as done' : 'Save progress'}
          size="lg"
          block
          disabled={!amountValid || !changed || busy}
          onPress={save}
        />
        <Button label="Cancel" tone="plain" block disabled={busy} onPress={onClose} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  badge: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    borderWidth: border.width,
  },
  emoji: {
    fontSize: 26,
    lineHeight: 34,
  },
  group: {
    gap: space.sm,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.md,
  },
  amount: {
    minWidth: 140,
    height: 56,
    paddingHorizontal: space.md,
    textAlign: 'center',
    fontFamily: fonts.display,
    fontSize: 26,
    borderRadius: radius.md,
    borderWidth: border.width,
  },
  actions: {
    gap: space.sm,
  },
});
