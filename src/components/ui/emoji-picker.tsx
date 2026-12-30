import { Pressable, StyleSheet, Text, View } from 'react-native';

import { border, radius, space } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export type EmojiPickerProps = {
  options: readonly string[];
  value: string;
  onChange: (emoji: string) => void;
};

/** A grid of emoji to pick one from. */
export function EmojiPicker({ options, value, onChange }: EmojiPickerProps) {
  const theme = useTheme();
  return (
    <View style={styles.root} accessibilityRole="radiogroup">
      {options.map((item) => {
        const selected = item === value;
        return (
          <Pressable
            key={item}
            accessibilityRole="radio"
            accessibilityLabel={item}
            accessibilityState={{ selected }}
            onPress={() => onChange(item)}
            style={[
              styles.item,
              {
                backgroundColor: selected ? theme.surface : 'transparent',
                borderColor: selected ? theme.text : 'transparent',
              },
            ]}>
            <Text style={styles.emoji} allowFontScaling={false}>
              {item}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  item: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: border.width,
  },
  emoji: {
    fontSize: 24,
    lineHeight: 32,
  },
});
