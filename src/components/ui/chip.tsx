import type { ReactNode } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { accents, border, radius, space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import { AppText } from './app-text';

export type ChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  tone?: AccentName;
  icon?: ReactNode;
  /** Read by screen readers in place of the label, for terse labels such as "M". */
  accessibilityLabel?: string;
};

/** A small toggle, used where several choices can be on at once. */
export function Chip({ label, selected, onPress, tone = 'leaf', icon, accessibilityLabel }: ChipProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      hitSlop={4}
      style={[
        styles.root,
        {
          backgroundColor: selected ? accents[tone].face : theme.surface,
          borderColor: theme.outline,
        },
      ]}>
      {icon}
      <AppText variant="label" color={selected ? theme.onAccent : theme.text}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
    minWidth: 44,
    minHeight: 40,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: border.width,
  },
});
