import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { accents, border, radius, space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import { AppText } from './app-text';
import { Card } from './card';

export type EmptyStateProps = {
  icon: ReactNode;
  tone: AccentName;
  title: string;
  body: string;
  /** Usually a button that starts the first action. */
  action?: ReactNode;
};

/** Shown when a screen has nothing to list yet. */
export function EmptyState({ icon, tone, title, body, action }: EmptyStateProps) {
  const theme = useTheme();
  return (
    <Card>
      <View style={styles.inner}>
        <View
          style={[
            styles.badge,
            { backgroundColor: accents[tone].face, borderColor: theme.outline },
          ]}>
          {icon}
        </View>
        <AppText variant="heading" center>
          {title}
        </AppText>
        <AppText variant="body" soft center>
          {body}
        </AppText>
        {action ? <View style={styles.action}>{action}</View> : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  inner: {
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.lg,
  },
  badge: {
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.lg,
    borderWidth: border.width,
    marginBottom: space.sm,
  },
  action: {
    marginTop: space.md,
  },
});
