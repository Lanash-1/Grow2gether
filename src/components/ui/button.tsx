import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type PressableProps } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { accents, border, radius, space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import { AppText } from './app-text';

export type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  label: string;
  /** Accent color of the button face. `plain` uses the surface color. */
  tone?: AccentName | 'plain';
  size?: 'md' | 'lg';
  icon?: ReactNode;
  /** Stretch to the width of the container. */
  block?: boolean;
  /** Center in the container instead of sitting at its start. */
  center?: boolean;
};

const PRESS_MS = 70;

/**
 * A chunky button: the face sits on a darker edge and sinks onto it when
 * pressed.
 */
export function Button({
  label,
  tone = 'leaf',
  size = 'md',
  icon,
  block,
  center,
  disabled,
  onPressIn,
  onPressOut,
  ...rest
}: ButtonProps) {
  const theme = useTheme();
  const sunk = useSharedValue(0);

  const face = tone === 'plain' ? theme.surface : accents[tone].face;
  const edge = tone === 'plain' ? theme.edge : accents[tone].edge;
  const textColor = tone === 'plain' ? theme.text : theme.onAccent;

  const faceStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: sunk.get() * border.edge }],
  }));

  return (
    <Pressable
      {...rest}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      // Fades the button as one layer; otherwise the edge shows through the face on Android.
      needsOffscreenAlphaCompositing={!!disabled}
      onPressIn={(e) => {
        sunk.set(withTiming(1, { duration: PRESS_MS }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        sunk.set(withTiming(0, { duration: PRESS_MS }));
        onPressOut?.(e);
      }}
      style={[
        styles.root,
        center && styles.center,
        block && styles.block,
        disabled && styles.disabled,
      ]}>
      <View
        style={[
          styles.edge,
          { backgroundColor: edge, borderColor: theme.outline },
        ]}
      />
      <Animated.View
        style={[
          styles.face,
          size === 'lg' && styles.faceLg,
          { backgroundColor: face, borderColor: theme.outline },
          faceStyle,
        ]}>
        {icon}
        <AppText variant={size === 'lg' ? 'heading' : 'label'} color={textColor}>
          {label}
        </AppText>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    alignSelf: 'flex-start',
    paddingBottom: border.edge,
  },
  center: {
    alignSelf: 'center',
  },
  block: {
    alignSelf: 'stretch',
  },
  disabled: {
    opacity: 0.5,
  },
  edge: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: border.edge,
    bottom: 0,
    borderRadius: radius.md,
    borderWidth: border.width,
  },
  face: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    minHeight: 48,
    paddingHorizontal: space.xl,
    borderRadius: radius.md,
    borderWidth: border.width,
  },
  faceLg: {
    minHeight: 56,
    paddingHorizontal: space.xxl,
  },
});
