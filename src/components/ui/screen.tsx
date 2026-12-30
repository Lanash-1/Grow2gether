import { useRouter, type Href } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { usePageTitle } from '@/lib/page-title';
import { layout, space } from '@/theme/tokens';
import { useIsRoomy, useIsWide, useTheme } from '@/theme/use-theme';

import { AppText } from './app-text';
import { IconButton } from './icon-button';
import { OfflineNotice } from './offline-notice';

export type ScreenProps = {
  title: string;
  /** One line under the title. */
  subtitle?: string;
  /** Element shown at the left of the title, such as a circle's badge. */
  leading?: ReactNode;
  /** Element shown at the right of the header, such as an add button. */
  action?: ReactNode;
  /**
   * Shows a back button leading to this route, the page's parent. It goes up
   * the hierarchy rather than back through history, so it lands in the same
   * place however the page was reached.
   */
  back?: Href;
  /**
   * Content that supports the rest, such as a circle's feed. On a roomy
   * window it gets a column of its own at the right; otherwise it follows
   * the rest of the page.
   */
  aside?: ReactNode;
  children?: ReactNode;
};

/** Scrolling page with a title header, centered at a readable width. */
export function Screen({ title, subtitle, leading, action, back, aside, children }: ScreenProps) {
  const theme = useTheme();
  const wide = useIsWide();
  const split = useIsRoomy() && !!aside;
  const insets = useSafeAreaInsets();
  const router = useRouter();
  usePageTitle(title);

  return (
    // Shrinks the page above the keyboard, so a field being typed in stays in view.
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScrollView
        // The inset sits outside the scrolling content so text never slides under the status bar.
        style={{ flex: 1, marginTop: insets.top }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: wide ? space.xxl : space.lg,
            paddingBottom: space.xxl,
            paddingHorizontal: wide ? space.xxl : space.lg,
          },
        ]}>
        <View style={[styles.column, split && styles.splitColumn]}>
          <OfflineNotice />
          {back ? (
            <IconButton
              label="Back"
              icon={<ChevronLeft size={24} color={theme.text} strokeWidth={2.5} />}
              onPress={() => router.dismissTo(back)}
            />
          ) : null}
          <View style={styles.header}>
            {leading}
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
          {split ? (
            <View style={styles.columns}>
              <View style={styles.main}>{children}</View>
              <View style={styles.aside}>{aside}</View>
            </View>
          ) : (
            <>
              {children}
              {aside}
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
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
  splitColumn: {
    maxWidth: layout.contentMaxWidth + space.xxl + layout.asideWidth,
  },
  columns: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.xxl,
  },
  main: {
    flex: 1,
    // Lets long text inside shrink instead of pushing the aside out.
    minWidth: 0,
    gap: space.xl,
  },
  aside: {
    width: layout.asideWidth,
    gap: space.xl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.lg,
  },
  headerText: {
    flex: 1,
    gap: space.xs,
  },
});
