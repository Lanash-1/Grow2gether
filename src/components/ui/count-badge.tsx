import { StyleSheet, View } from 'react-native';

import { border, palette } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import { AppText } from './app-text';

export type CountBadgeProps = {
  /** Hidden at zero; `9+` from ten on. */
  count: number;
};

/**
 * A small count pinned to the top right corner of whatever it is placed
 * with, such as unread messages on a button. Wrap the two in a `View`. It is
 * hidden from screen readers: say the count in the label of the thing itself.
 */
export function CountBadge({ count }: CountBadgeProps) {
  const theme = useTheme();
  if (count <= 0) return null;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.badge, { borderColor: theme.outline }]}>
      <AppText variant="tiny" color={theme.onAccent} style={styles.text}>
        {count > 9 ? '9+' : count}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    top: -6,
    right: -6,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: border.width,
    backgroundColor: palette.coral,
  },
  text: {
    lineHeight: 14,
  },
});
