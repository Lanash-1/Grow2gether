import type { ReactNode } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { palette, space } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import { AppText } from './app-text';

export type ToggleRowProps = {
  label: string;
  description?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  /** Shown before the label, such as a circle's badge. */
  leading?: ReactNode;
  disabled?: boolean;
};

const THUMB = palette.white;

/** A setting that is on or off, with its switch at the end of the row. */
export function ToggleRow({ label, description, value, onChange, leading, disabled }: ToggleRowProps) {
  const theme = useTheme();
  return (
    <View style={styles.root}>
      {leading}
      <View style={styles.text}>
        <AppText variant="bodyBold">{label}</AppText>
        {description ? (
          <AppText variant="small" soft>
            {description}
          </AppText>
        ) : null}
      </View>
      <Switch
        accessibilityLabel={label}
        accessibilityHint={description}
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ false: theme.textSoft, true: palette.leaf }}
        // White in both themes, so the thumb stands out from either track.
        thumbColor={THUMB}
        ios_backgroundColor={theme.textSoft}
        // The web switch colors its thumb separately when on.
        {...{ activeThumbColor: THUMB }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 48,
  },
  text: {
    flex: 1,
    gap: 2,
  },
});
