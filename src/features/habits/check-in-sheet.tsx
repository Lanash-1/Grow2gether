import { Image } from 'expo-image';
import { Camera, ImagePlus, Minus, Plus, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { TextField } from '@/components/ui/text-field';
import { formatDay, localDateIn, type LocalDate } from '@/lib/dates';
import { messageOf } from '@/lib/errors';
import { accents, border, fonts, palette, radius, space, type AccentName } from '@/theme/tokens';
import { useIsWide, useTheme } from '@/theme/use-theme';

import { useCheckIn, useUndoCheckIn, type MyHabit } from './api';
import { PhotoError, pickPhoto, removeCheckinPhoto, uploadCheckinPhoto, usePhotoUrl } from './photos';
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
  const wide = useIsWide();
  const insets = useSafeAreaInsets();
  const theme = useTheme();

  return (
    <Modal
      visible={habit !== null}
      transparent
      animationType={wide ? 'fade' : 'slide'}
      onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.fill}>
        <Pressable
          style={[styles.backdrop, wide ? styles.backdropWide : styles.backdropNarrow]}
          onPress={onClose}
          accessible={false}>
          <Pressable
            accessible={false}
            onPress={() => {}}
            style={[
              styles.sheet,
              wide ? styles.sheetWide : styles.sheetNarrow,
              {
                backgroundColor: theme.bg,
                borderColor: theme.outline,
                paddingBottom: space.lg + (wide ? 0 : insets.bottom),
              },
            ]}>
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
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

type Photo =
  | { kind: 'none' }
  /** Already uploaded and attached to the check-in. */
  | { kind: 'stored'; path: string }
  /** Chosen just now; uploaded when the check-in is saved. */
  | { kind: 'picked'; uri: string };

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
  const storedUrl = usePhotoUrl(photo.kind === 'stored' ? photo.path : null);

  const amountNumber = Number(amount.replace(',', '.'));
  const amountValid = !isCount || (Number.isFinite(amountNumber) && amountNumber > 0);
  // The server lets a check-in be taken back only on the day it was made.
  const canUndo = !!existing && localDateIn(timezone, new Date(existing.created_at)) === today;

  function step(by: number) {
    const current = Number.isFinite(amountNumber) ? amountNumber : 0;
    setAmount(formatAmount(Math.max(0, current + by)));
  }

  async function choose(source: 'camera' | 'library') {
    setError(null);
    try {
      const uri = await pickPhoto(source);
      if (uri) setPhoto({ kind: 'picked', uri });
    } catch (e) {
      setError(e instanceof PhotoError ? e.message : 'Could not open that photo. Try another one.');
    }
  }

  async function save() {
    if (!amountValid || busy) return;
    setBusy(true);
    setError(null);
    let uploaded: string | null = null;
    try {
      let photoPath = photo.kind === 'stored' ? photo.path : null;
      if (photo.kind === 'picked') {
        uploaded = await uploadCheckinPhoto(habit.owner_id, habit.id, date, photo.uri);
        photoPath = uploaded;
      }
      await checkIn.mutateAsync({ habit, date, value: amountNumber, note, photoPath });
      if (existing?.photo_path && existing.photo_path !== photoPath) {
        void removeCheckinPhoto(existing.photo_path);
      }
      onClose();
    } catch (e) {
      if (uploaded) void removeCheckinPhoto(uploaded);
      setBusy(false);
      setError(messageOf(e, 'Could not save your check-in. Check your connection and try again.'));
    }
  }

  async function takeBack() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await undo.mutateAsync({ habitId: habit.id, date });
      if (existing?.photo_path) void removeCheckinPhoto(existing.photo_path);
      onClose();
    } catch (e) {
      setBusy(false);
      setError(messageOf(e, 'Could not undo that check-in. Check your connection and try again.'));
    }
  }

  const photoUri = photo.kind === 'picked' ? photo.uri : storedUrl.data;
  const saveLabel = busy
    ? 'Saving...'
    : existing
      ? 'Save changes'
      : date < today
        ? 'Check in for yesterday'
        : 'Check in';

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.body}
      showsVerticalScrollIndicator={false}>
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

      <View style={styles.group}>
        <AppText variant="label">Photo (optional)</AppText>
        {photo.kind !== 'none' ? (
          <View style={[styles.photoFrame, { borderColor: theme.outline, backgroundColor: theme.surfaceAlt }]}>
            {photoUri ? (
              <Image
                source={{ uri: photoUri }}
                style={styles.photo}
                contentFit="cover"
                accessibilityLabel="Photo attached to this check-in"
              />
            ) : (
              <AppText variant="small" soft center>
                {storedUrl.isError ? 'Could not load the photo.' : 'Loading photo...'}
              </AppText>
            )}
          </View>
        ) : null}
        <View style={styles.photoActions}>
          {Platform.OS !== 'web' ? (
            <Button
              label="Take photo"
              tone="plain"
              icon={<Camera size={18} color={theme.text} strokeWidth={2.5} />}
              onPress={() => choose('camera')}
            />
          ) : null}
          <Button
            label={photo.kind === 'none' ? 'Choose photo' : 'Change'}
            tone="plain"
            icon={<ImagePlus size={18} color={theme.text} strokeWidth={2.5} />}
            onPress={() => choose('library')}
          />
          {photo.kind !== 'none' ? (
            <Button
              label="Remove"
              tone="plain"
              icon={<Trash2 size={18} color={theme.text} strokeWidth={2.5} />}
              onPress={() => setPhoto({ kind: 'none' })}
            />
          ) : null}
        </View>
      </View>

      {error ? (
        <AppText variant="small" center color={palette.coralDeep} accessibilityRole="alert">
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 18, 43, 0.6)',
  },
  backdropNarrow: {
    justifyContent: 'flex-end',
  },
  backdropWide: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.xl,
  },
  sheet: {
    maxHeight: '92%',
    borderWidth: border.width,
  },
  sheetNarrow: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderBottomWidth: 0,
  },
  sheetWide: {
    width: '100%',
    maxWidth: 460,
    borderRadius: radius.xl,
  },
  body: {
    gap: space.lg,
    padding: space.lg,
    paddingBottom: 0,
  },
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
  photoFrame: {
    aspectRatio: 4 / 3,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: radius.lg,
    borderWidth: border.width,
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  photoActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  actions: {
    gap: space.sm,
  },
});
