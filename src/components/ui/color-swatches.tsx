import { Pressable, StyleSheet, View } from 'react-native';

import { accents, border, space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export const ACCENT_CHOICES: AccentName[] = ['leaf', 'sun', 'coral', 'sky', 'grape', 'pink'];

const LABELS: Record<AccentName, string> = {
  leaf: 'Green',
  sun: 'Yellow',
  coral: 'Red',
  sky: 'Blue',
  grape: 'Purple',
  pink: 'Pink',
};

export type ColorSwatchesProps = {
  value: AccentName;
  onChange: (color: AccentName) => void;
};

/** A row of the six accent colors to pick one from. */
export function ColorSwatches({ value, onChange }: ColorSwatchesProps) {
  const theme = useTheme();
  return (
    <View style={styles.row} accessibilityRole="radiogroup">
      {ACCENT_CHOICES.map((color) => {
        const selected = color === value;
        return (
          <Pressable
            key={color}
            accessibilityRole="radio"
            accessibilityLabel={LABELS[color]}
            accessibilityState={{ selected }}
            onPress={() => onChange(color)}
            hitSlop={6}
            style={[
              styles.swatch,
              {
                backgroundColor: accents[color].face,
                // The text color stands out from the page in both themes.
                borderColor: selected ? theme.text : theme.outline,
                borderWidth: selected ? 4 : border.width,
                transform: [{ scale: selected ? 1.15 : 1 }],
              },
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: space.md,
  },
  swatch: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
});
