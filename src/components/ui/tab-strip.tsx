import { useCallback, useEffect, useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { accents, border, radius, space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import { AppText } from './app-text';

export type TabStripProps<T extends string> = {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  tone?: AccentName;
};

/**
 * A row of views to switch between. Unlike `Segmented` the tabs are as wide
 * as their labels, and the row scrolls sideways when they do not all fit,
 * keeping the selected tab in view.
 */
export function TabStrip<T extends string>({
  options,
  value,
  onChange,
  tone = 'leaf',
}: TabStripProps<T>) {
  const theme = useTheme();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  /** Where each tab sits in the row, once laid out. */
  const spans = useRef(new Map<T, { x: number; width: number }>());
  const width = useRef(0);

  /** Brings the selected tab to the middle of the row, as far as the row goes. */
  const reveal = useCallback(
    (animated: boolean) => {
      const span = spans.current.get(value);
      if (!span || width.current === 0) return;
      const x = Math.max(0, span.x + span.width / 2 - width.current / 2);
      scroller.current?.scrollTo({ x, animated });
    },
    [value],
  );

  // The selection can change from outside, such as from a link naming a view.
  useEffect(() => reveal(true), [reveal]);

  return (
    <ScrollView
      ref={scroller}
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      style={styles.root}
      contentContainerStyle={styles.row}
      onLayout={(event) => {
        width.current = event.nativeEvent.layout.width;
        reveal(false);
      }}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            onLayout={(event) => {
              const { x, width: tabWidth } = event.nativeEvent.layout;
              spans.current.set(option.value, { x, width: tabWidth });
              if (selected) reveal(false);
            }}
            style={[
              styles.tab,
              {
                backgroundColor: selected ? accents[tone].face : theme.surfaceAlt,
                borderColor: theme.outline,
              },
            ]}>
            <AppText variant="label" color={selected ? theme.onAccent : theme.textSoft}>
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: {
    // A horizontal scroll view otherwise stretches to fill a column.
    flexGrow: 0,
  },
  row: {
    gap: space.sm,
  },
  tab: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    borderWidth: border.width,
  },
});
