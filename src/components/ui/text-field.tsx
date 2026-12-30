import { useState, type ComponentProps } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { border, palette, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import { AppText } from './app-text';

export type TextFieldProps = ComponentProps<typeof TextInput> & {
  label: string;
  /** Shown under the field in place of the hint when set. */
  error?: string;
  hint?: string;
};

/** A labelled text input in the app's outlined style. */
export function TextField({ label, error, hint, style, onFocus, onBlur, ...rest }: TextFieldProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.root}>
      <AppText variant="label">{label}</AppText>
      <TextInput
        {...rest}
        accessibilityLabel={label}
        placeholderTextColor={theme.textSoft}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          styles.input,
          type.bodyBold,
          {
            color: theme.text,
            backgroundColor: theme.surface,
            borderColor: error ? palette.coral : focused ? palette.leafDeep : theme.outline,
          },
          style,
        ]}
      />
      {error || hint ? (
        <AppText variant="small" soft={!error} color={error ? palette.coralDeep : undefined}>
          {error ?? hint}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: space.xs,
  },
  input: {
    minHeight: 52,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.md,
    borderWidth: border.width,
  },
});
