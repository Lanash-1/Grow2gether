import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Character } from '@/characters/character';
import type { Mood } from '@/characters/types';
import { space } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import { AppText } from './app-text';

export type StatusScreenProps = {
  mood: Mood;
  title: string;
  body?: string;
  /** Usually a retry button. */
  action?: ReactNode;
};

/** A full-screen message with a character, for loading and failure states. */
export function StatusScreen({ mood, title, body, action }: StatusScreenProps) {
  const theme = useTheme();
  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <Character mood={mood} size={140} />
      <AppText variant="heading" center>
        {title}
      </AppText>
      {body ? (
        <AppText variant="body" soft center>
          {body}
        </AppText>
      ) : null}
      {action ? <View style={styles.action}>{action}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    padding: space.xl,
  },
  action: {
    marginTop: space.lg,
  },
});
