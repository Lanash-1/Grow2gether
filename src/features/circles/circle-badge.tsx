import { StyleSheet, Text, View } from 'react-native';

import { accents, border, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export type CircleBadgeProps = {
  emoji: string;
  color: string;
  size?: number;
};

/** A circle's emoji on its color, used wherever the circle is named. */
export function CircleBadge({ emoji, color, size = 52 }: CircleBadgeProps) {
  const theme = useTheme();
  const accent = accents[color as AccentName] ?? accents.leaf;
  return (
    <View
      style={[
        styles.root,
        {
          width: size,
          height: size,
          borderRadius: size * 0.32,
          backgroundColor: accent.face,
          borderColor: theme.outline,
        },
      ]}>
      <Text style={{ fontSize: size * 0.5, lineHeight: size * 0.66 }} allowFontScaling={false}>
        {emoji}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: border.width,
  },
});
