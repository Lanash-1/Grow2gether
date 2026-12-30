import type { ReactNode } from 'react';
import { Pressable, StyleSheet, type PressableProps } from 'react-native';

import { border } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export type IconButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  icon: ReactNode;
  /** Read by screen readers; the button has no visible text. */
  label: string;
};

/** A round button holding only an icon. */
export function IconButton({ icon, label, disabled, ...rest }: IconButtonProps) {
  const theme = useTheme();
  return (
    <Pressable
      {...rest}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      hitSlop={6}
      style={({ pressed }) => [
        styles.root,
        {
          backgroundColor: pressed ? theme.surfaceAlt : theme.surface,
          borderColor: theme.outline,
          opacity: disabled ? 0.5 : 1,
        },
      ]}>
      {icon}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    borderWidth: border.width,
  },
});
