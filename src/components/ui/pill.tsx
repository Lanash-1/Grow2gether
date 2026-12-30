import { StyleSheet, View } from 'react-native';

import { accents, radius, space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import { AppText } from './app-text';

export type PillProps = {
  label: string;
  /** Accent fill. Without it the pill is a quiet outline. */
  tone?: AccentName;
};

/** A small label, such as "Owner" or "You". */
export function Pill({ label, tone }: PillProps) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: tone ? accents[tone].face : theme.surfaceAlt,
          borderColor: theme.outline,
        },
      ]}>
      <AppText variant="tiny" color={tone ? theme.onAccent : theme.text}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    paddingHorizontal: space.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    borderWidth: 1.5,
  },
});
