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
 * as their labels, and the row scrolls sideways when they do not all fit.
 */
export function TabStrip<T extends string>({
  options,
  value,
  onChange,
  tone = 'leaf',
}: TabStripProps<T>) {
  const theme = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      style={styles.root}
      contentContainerStyle={styles.row}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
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
