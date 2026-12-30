import { onlineManager } from '@tanstack/react-query';
import { Minus, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Sheet } from '@/components/ui/sheet';
import { TextField } from '@/components/ui/text-field';
import { formatDay, localDateIn, type LocalDate } from '@/lib/dates';
import { messageOf } from '@/lib/errors';
import { accents, border, fonts, radius, space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import { sentOrHeld, useCheckIn, useUndoCheckIn, type MyHabit } from './api';
import { PhotoField, type Photo } from './photo-field';
import { removePhoto, uploadCheckinPhoto } from './photos';
import { formatAmount } from './schedule';

export type CheckInSheetProps = {
  /** The habit to check in; null keeps the sheet closed. */
  habit: MyHabit | null;
  /** The day being recorded: today, or yesterday when catching up. */
  date: LocalDate;
  today: LocalDate;
  /** The person's timezone, which decides whether a check-in can still be undone. */
  timezone: string;
  onClose: () => void;
};

/** Records a habit for a day with an optional amount, note and photo. */
export function CheckInSheet({ habit, date, today, timezone, onClose }: CheckInSheetProps) {
  return (
    <Sheet visible={habit !== null} onClose={onClose}>
      {habit ? (
        // Keyed so the fields start fresh for each habit and day.
        <SheetBody
          key={`${habit.id}:${date}`}
          habit={habit}
          date={date}
          today={today}
          timezone={timezone}
          onClose={onClose}
        />
      ) : null}
    </Sheet>
  );
}

function SheetBody({
  habit,
  date,
  today,
  timezone,
  onClose,
}: Omit<CheckInSheetProps, 'habit'> & { habit: MyHabit }) {
  const theme = useTheme();
  const accent = accents[habit.color as AccentName] ?? accents.leaf;
  const existing = habit.checkins.find((c) => c.local_date === date);
  const isCount = habit.kind === 'count';
  const target = habit.target ?? 0;

  const [amount, setAmount] = useState(existing ? formatAmount(existing.value) : '');
  const [note, setNote] = useState(existing?.note ?? '');
  const [photo, setPhoto] = useState<Photo>(
    existing?.photo_path ? { kind: 'stored', path: existing.photo_path } : { kind: 'none' },
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const checkIn = useCheckIn(today);
  const undo = useUndoCheckIn();

  const amountNumber = Number(amount.replace(',', '.'));
  const amountValid = !isCount || (Number.isFinite(amountNumber) && amountNumber > 0);
  // The server lets a check-in be taken back only on the day it was made.
  const canUndo = !!existing && localDateIn(timezone, new Date(existing.created_at)) === today;

  function step(by: number) {
    const current = Number.isFinite(amountNumber) ? amountNumber : 0;
    setAmount(formatAmount(Math.max(0, current + by)));
  }

  async function save() {
    if (!amountValid || busy) return;
    if (photo.kind === 'picked' && !onlineManager.isOnline()) {
      // A check-in can wait for a connection; a photo cannot be kept until then.
      setError(
        'A photo needs a connection. Remove it to check in now, or try again when you are online.',
      );
      return;
    }
    setBusy(true);
    setError(null);
    let uploaded: string | null = null;
    try {
      let photoPath = photo.kind === 'stored' ? photo.path : null;
      if (photo.kind === 'picked') {
        uploaded = await uploadCheckinPhoto(habit.owner_id, habit.id, date, photo.uri);
        photoPath = uploaded;
      }
      const sending = checkIn.mutateAsync({ habit, date, value: amountNumber, note, photoPath });
      // Without a connection the check-in is kept and sent later; the old
      // photo stays until then, as the check-in still points at it.
      const outcome = await sentOrHeld(sending);
      if (outcome === 'sent' && existing?.photo_path && existing.photo_path !== photoPath) {
        void removePhoto(existing.photo_path);
      }
      onClose();
    } catch (e) {
      if (uploaded) void removePhoto(uploaded);
      setBusy(false);
      setError(messageOf(e, 'Could not save your check-in. Check your connection and try again.'));
    }
  }

  async function takeBack() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const outcome = await sentOrHeld(undo.mutateAsync({ habitId: habit.id, date }));
      if (outcome === 'sent' && existing?.photo_path) void removePhoto(existing.photo_path);
      onClose();
    } catch (e) {
      setBusy(false);
      setError(messageOf(e, 'Could not undo that check-in. Check your connection and try again.'));
    }
  }

  const saveLabel = busy
    ? 'Saving...'
    : existing
      ? 'Save changes'
      : date < today
        ? 'Check in for yesterday'
        : 'Check in';

  return (
    <>
      <View style={styles.header}>
        <View style={[styles.badge, { backgroundColor: accent.face, borderColor: theme.outline }]}>
          <Text style={styles.emoji} allowFontScaling={false}>
            {habit.emoji}
          </Text>
        </View>
        <View style={styles.headerText}>
          <AppText variant="heading" numberOfLines={2} accessibilityRole="header">
            {habit.title}
          </AppText>
          <AppText variant="small" soft>
            {date === today ? 'Today' : 'Yesterday'}, {formatDay(date)}
            {date < today ? ' · will show as added late' : ''}
          </AppText>
        </View>
      </View>

      {isCount ? (
        <View style={styles.group}>
          <AppText variant="label">
            How much so far? Target {formatAmount(target)}
            {habit.unit ? ` ${habit.unit}` : ''}
          </AppText>
          <View style={styles.amountRow}>
            <IconButton
              label="Decrease amount"
              icon={<Minus size={22} color={theme.text} strokeWidth={2.5} />}
              onPress={() => step(-1)}
            />
            <TextInput
              accessibilityLabel="Amount"
              value={amount}
              onChangeText={setAmount}
              placeholder="0"
              placeholderTextColor={theme.textSoft}
              keyboardType="decimal-pad"
              maxLength={8}
              selectTextOnFocus
              style={[
                styles.amount,
                { color: theme.text, backgroundColor: theme.surface, borderColor: theme.outline },
              ]}
            />
            <IconButton
              label="Increase amount"
              icon={<Plus size={22} color={theme.text} strokeWidth={2.5} />}
              onPress={() => step(1)}
            />
          </View>
          {amountNumber < target || !amountValid ? (
            <Button
              label={`Set to ${formatAmount(target)}`}
              tone="plain"
              center
              onPress={() => setAmount(formatAmount(target))}
            />
          ) : null}
        </View>
      ) : null}

      <TextField
        label="Note (optional)"
        placeholder="How did it go?"
        value={note}
        onChangeText={setNote}
        maxLength={280}
        multiline
        autoCapitalize="sentences"
      />

      <PhotoField photo={photo} onChange={setPhoto} onError={setError} attachedTo="this check-in" />

      {error ? (
        <AppText variant="small" center tone="danger" accessibilityRole="alert">
          {error}
        </AppText>
      ) : null}

      <View style={styles.actions}>
        <Button label={saveLabel} size="lg" block disabled={!amountValid || busy} onPress={save} />
        {canUndo ? (
          <Button label="Undo check-in" tone="coral" block disabled={busy} onPress={takeBack} />
        ) : null}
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
    minWidth: 120,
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
