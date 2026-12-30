import { Text, type TextProps } from 'react-native';

import { type TextVariant, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export type AppTextProps = TextProps & {
  variant?: TextVariant;
  /** Use the secondary text color. */
  soft?: boolean;
  /**
   * Colored text that stays readable in both themes: `danger` for a problem,
   * `good` for something done, `gold` for a celebration.
   */
  tone?: 'danger' | 'good' | 'gold';
  /** Override the color, for text placed on an accent. */
  color?: string;
  center?: boolean;
};

export function AppText({
  variant = 'body',
  soft,
  tone,
  color,
  center,
  style,
  ...rest
}: AppTextProps) {
  const theme = useTheme();
  // An alert is read out when it appears. Browsers do so for the role alone;
  // Android has to be told that the text is one to announce.
  const announced = rest.accessibilityRole === 'alert' ? 'polite' : undefined;
  return (
    <Text
      accessibilityLiveRegion={announced}
      {...rest}
      style={[
        type[variant],
        { color: color ?? (tone ? theme[tone] : soft ? theme.textSoft : theme.text) },
        center && { textAlign: 'center' },
        style,
      ]}
    />
  );
}
