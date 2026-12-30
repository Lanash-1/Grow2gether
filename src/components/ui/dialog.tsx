import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { space, type AccentName } from '@/theme/tokens';

import { AppText } from './app-text';
import { Button } from './button';
import { Card } from './card';

export type DialogProps = {
  visible: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  /** `coral` marks an action that removes something. */
  tone?: AccentName;
  /** Disables the buttons while the action runs. */
  busy?: boolean;
  /** Shown in place of the body's follow-up when the action failed. */
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
};

/** Asks the person to confirm an action. Works the same on Android and web. */
export function Dialog({
  visible,
  title,
  body,
  confirmLabel,
  tone = 'leaf',
  busy,
  error,
  onConfirm,
  onCancel,
}: DialogProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={busy ? undefined : onCancel} accessible={false}>
        {/* Presses inside the card must not close the dialog. */}
        <Pressable style={styles.holder} onPress={() => {}} accessible={false}>
          <Card accessibilityRole="alert" accessibilityViewIsModal>
            <View style={styles.content}>
              <AppText variant="heading" accessibilityRole="header">
                {title}
              </AppText>
              <AppText variant="body" soft>
                {body}
              </AppText>
              {error ? (
                <AppText variant="small" tone="danger" accessibilityRole="alert">
                  {error}
                </AppText>
              ) : null}
              <View style={styles.actions}>
                <Button label="Cancel" tone="plain" disabled={busy} onPress={onCancel} />
                <Button label={confirmLabel} tone={tone} disabled={busy} onPress={onConfirm} />
              </View>
            </View>
          </Card>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.xl,
    backgroundColor: 'rgba(20, 18, 43, 0.6)',
  },
  holder: {
    width: '100%',
    maxWidth: 420,
  },
  content: {
    gap: space.md,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: space.md,
    marginTop: space.sm,
  },
});
