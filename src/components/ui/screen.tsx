import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { layout, space } from '@/theme/tokens';
import { useIsWide, useTheme } from '@/theme/use-theme';

import { AppText } from './app-text';

export type ScreenProps = {
  title: string;
  /** One line under the title. */
  subtitle?: string;
  /** Element shown at the right of the header, such as an add button. */
  action?: ReactNode;
  children?: ReactNode;
};

/** Scrolling page with a title header, centered at a readable width. */
export function Screen({ title, subtitle, action, children }: ScreenProps) {
  const theme = useTheme();
  const wide = useIsWide();
  const insets = useSafeAreaInsets();

  return (
    <ScrollView
      // The inset sits outside the scrolling content so text never slides under the status bar.
      style={{ flex: 1, backgroundColor: theme.bg, marginTop: insets.top }}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: wide ? space.xxl : space.lg,
          paddingBottom: space.xxl,
          paddingHorizontal: wide ? space.xxl : space.lg,
        },
      ]}>
      <View style={styles.column}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <AppText variant="display" accessibilityRole="header">
              {title}
            </AppText>
            {subtitle ? (
              <AppText variant="body" soft>
                {subtitle}
              </AppText>
            ) : null}
          </View>
          {action}
        </View>
        {children}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    alignItems: 'center',
  },
  column: {
    width: '100%',
    maxWidth: layout.contentMaxWidth,
    gap: space.xl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: space.lg,
  },
  headerText: {
    flex: 1,
    gap: space.xs,
  },
});
