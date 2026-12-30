import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { border, radius, space } from '@/theme/tokens';
import { useIsWide, useTheme } from '@/theme/use-theme';

export type SheetProps = {
  visible: boolean;
  onClose: () => void;
  children?: ReactNode;
};

/**
 * A panel for a short task: it slides up from the bottom on phones and sits
 * in the middle of wide screens. Its content scrolls if it is too tall.
 */
export function Sheet({ visible, onClose, children }: SheetProps) {
  const wide = useIsWide();
  const insets = useSafeAreaInsets();
  const theme = useTheme();

  return (
    <Modal
      visible={visible}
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
          {/* Presses inside the panel must not close it. */}
          <Pressable
            accessible={false}
            // Screen readers stay inside the panel while it is open.
            accessibilityViewIsModal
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
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.body}
              showsVerticalScrollIndicator={false}>
              {children}
            </ScrollView>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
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
});
