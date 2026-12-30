import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { TextField } from '@/components/ui/text-field';
import { messageOf } from '@/lib/errors';
import { border, palette, radius, space } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import { NUDGE_MAX_LENGTH, NUDGE_PRESETS, useSendNudge } from './api';

export type NudgeTarget = {
  habit: { id: string; title: string; emoji: string };
  /** Whose habit it is. */
  name: string;
  circleId: string;
};

export type NudgeSheetProps = {
  /** Who to nudge about what; null keeps the sheet closed. */
  target: NudgeTarget | null;
  onClose: () => void;
};

/** Picks or writes a short message and sends it as a nudge. */
export function NudgeSheet({ target, onClose }: NudgeSheetProps) {
  return (
    <Modal visible={target !== null} transparent animationType="fade" onRequestClose={onClose}>
      {/* Mounted per target, so each nudge starts from a fresh message. */}
      {target ? <NudgeForm key={target.habit.id} target={target} onClose={onClose} /> : null}
    </Modal>
  );
}

function NudgeForm({ target, onClose }: { target: NudgeTarget; onClose: () => void }) {
  const theme = useTheme();
  const send = useSendNudge();
  const presets = NUDGE_PRESETS.map((preset) => preset.replace('{habit}', target.habit.title)).filter(
    (preset) => preset.length <= NUDGE_MAX_LENGTH,
  );
  const [message, setMessage] = useState(presets[0]);
  const text = message.trim();

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.fill}>
      <Pressable
        style={styles.backdrop}
        onPress={send.isPending ? undefined : onClose}
        accessible={false}>
        {/* Presses inside the card must not close the sheet. */}
        <Pressable style={styles.holder} onPress={() => {}} accessible={false}>
          <Card>
            <View style={styles.content}>
              <View style={styles.heading}>
                <AppText variant="heading" accessibilityRole="header">
                  Nudge {target.name}
                </AppText>
                <AppText variant="body" soft>
                  {target.habit.emoji} {target.habit.title} is still open today.
                </AppText>
              </View>

              <View style={styles.presets} accessibilityRole="radiogroup">
                {presets.map((preset) => {
                  const selected = text === preset;
                  return (
                    <Pressable
                      key={preset}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      onPress={() => setMessage(preset)}
                      style={[
                        styles.preset,
                        {
                          borderColor: theme.outline,
                          backgroundColor: selected ? palette.sun : theme.surface,
                        },
                      ]}>
                      <AppText variant="label" color={selected ? theme.onAccent : undefined}>
                        {preset}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>

              <TextField
                label="Message"
                value={message}
                onChangeText={setMessage}
                maxLength={NUDGE_MAX_LENGTH}
                placeholder="Say it your way"
                returnKeyType="done"
                error={
                  send.isError
                    ? messageOf(send.error, 'Could not send the nudge. Check your connection and try again.')
                    : undefined
                }
                hint={`${NUDGE_MAX_LENGTH - message.length} characters left`}
              />

              <View style={styles.buttons}>
                <Button label="Cancel" tone="plain" disabled={send.isPending} onPress={onClose} />
                <Button
                  label={send.isPending ? 'Sending...' : 'Send nudge'}
                  tone="sun"
                  disabled={!text || send.isPending}
                  onPress={() =>
                    send.mutate(
                      { habitId: target.habit.id, circleId: target.circleId, message: text },
                      { onSuccess: onClose },
                    )
                  }
                />
              </View>
            </View>
          </Card>
        </Pressable>
      </Pressable>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.lg,
    backgroundColor: 'rgba(20, 18, 43, 0.6)',
  },
  holder: {
    width: '100%',
    maxWidth: 420,
  },
  content: {
    gap: space.lg,
  },
  heading: {
    gap: space.xs,
  },
  presets: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  preset: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: border.width,
  },
  buttons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: space.md,
  },
});
