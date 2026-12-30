import { Minus, Plus } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { space } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import { AppText } from './app-text';
import { IconButton } from './icon-button';

export type StepperProps = {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** What is being counted, read with the buttons: "Decrease glasses". */
  label: string;
  /** Text shown between the buttons; the value alone if omitted. */
  display?: string;
};

/** Minus and plus buttons around a number. */
export function Stepper({ value, onChange, min = 0, max = 100000, step = 1, label, display }: StepperProps) {
  const theme = useTheme();
  const clamp = (next: number) => Math.min(max, Math.max(min, Math.round(next * 100) / 100));
  return (
    <View style={styles.root}>
      <IconButton
        label={`Decrease ${label}`}
        icon={<Minus size={22} color={theme.text} strokeWidth={2.5} />}
        disabled={value <= min}
        onPress={() => onChange(clamp(value - step))}
      />
      <AppText variant="title" center style={styles.value} accessibilityLiveRegion="polite">
        {display ?? String(value)}
      </AppText>
      <IconButton
        label={`Increase ${label}`}
        icon={<Plus size={22} color={theme.text} strokeWidth={2.5} />}
        disabled={value >= max}
        onPress={() => onChange(clamp(value + step))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.lg,
  },
  value: {
    minWidth: 96,
  },
});
