import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { space, type AccentName } from '@/theme/tokens';

import { AppText } from './app-text';
import { Button } from './button';
import { Card } from './card';

export type SheetAction = {
  label: string;
  tone?: AccentName | 'plain';
  onPress: () => void;
};

export type ActionSheetProps = {
  visible: boolean;
  title: string;
  actions: SheetAction[];
  onClose: () => void;
};

/** A short list of things to do with one item, such as a circle member. */
export function ActionSheet({ visible, title, actions, onClose }: ActionSheetProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessible={false}>
        <Pressable style={styles.holder} onPress={() => {}} accessible={false}>
          <Card accessibilityViewIsModal>
            <View style={styles.content}>
              <AppText variant="heading" center accessibilityRole="header">
                {title}
              </AppText>
              {actions.map((action) => (
                <Button
                  key={action.label}
                  label={action.label}
                  tone={action.tone ?? 'plain'}
                  block
                  onPress={action.onPress}
                />
              ))}
              <Button label="Cancel" tone="plain" block onPress={onClose} />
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
    maxWidth: 360,
  },
  content: {
    gap: space.md,
  },
});
