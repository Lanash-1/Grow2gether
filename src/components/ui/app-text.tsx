import { Text, type TextProps } from 'react-native';

import { type TextVariant, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export type AppTextProps = TextProps & {
  variant?: TextVariant;
  /** Use the secondary text color. */
  soft?: boolean;
  /** Override the color, for text placed on an accent. */
  color?: string;
  center?: boolean;
};

export function AppText({ variant = 'body', soft, color, center, style, ...rest }: AppTextProps) {
  const theme = useTheme();
  return (
    <Text
      {...rest}
      style={[
        type[variant],
        { color: color ?? (soft ? theme.textSoft : theme.text) },
        center && { textAlign: 'center' },
        style,
      ]}
    />
  );
}
