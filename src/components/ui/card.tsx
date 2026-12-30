import { StyleSheet, View, type ViewProps } from 'react-native';

import { accents, border, radius, space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export type CardProps = ViewProps & {
  /** Fill the card with an accent color instead of the surface color. */
  tone?: AccentName;
  /** Drop the hard edge, for cards nested inside other cards. */
  flat?: boolean;
};

/** An outlined panel sitting on a hard offset edge. */
export function Card({ tone, flat, style, children, ...rest }: CardProps) {
  const theme = useTheme();
  const face = tone ? accents[tone].face : theme.surface;

  return (
    <View {...rest} style={[!flat && styles.root, style]}>
      {!flat && (
        <View style={[styles.edge, { backgroundColor: theme.edge, borderColor: theme.outline }]} />
      )}
      <View style={[styles.face, { backgroundColor: face, borderColor: theme.outline }]}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    paddingBottom: border.edge,
  },
  edge: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: border.edge,
    bottom: 0,
    borderRadius: radius.lg,
    borderWidth: border.width,
  },
  face: {
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: border.width,
  },
});
