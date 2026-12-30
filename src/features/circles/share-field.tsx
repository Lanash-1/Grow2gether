import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { border, palette, space } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import { useCircles } from './api';
import { CircleBadge } from './circle-badge';

export type ShareFieldProps = {
  /** The ids of the circles chosen. */
  value: string[];
  onChange: (circleIds: string[]) => void;
  /** What is being shared, such as "habit". */
  what: string;
  /** What members of the chosen circles get to see. */
  shared: string;
  /** Circles that stay chosen, such as the circle of a challenge the habit belongs to. */
  locked?: readonly string[];
};

/** Picks which of the person's circles can see something of theirs. */
export function ShareField({ value, onChange, what, shared, locked = [] }: ShareFieldProps) {
  const theme = useTheme();
  const { data: circles } = useCircles();

  if (!circles || circles.length === 0) {
    return (
      <AppText variant="small" soft>
        Only you, for now. Once you are in a circle you can share {what}s with it.
      </AppText>
    );
  }

  return (
    <>
      <View style={styles.circles}>
        {circles.map((circle) => {
          const fixed = locked.includes(circle.id);
          const selected = fixed || value.includes(circle.id);
          return (
            <Pressable
              key={circle.id}
              accessibilityRole="checkbox"
              accessibilityLabel={`Share with ${circle.name}`}
              accessibilityState={{ checked: selected, disabled: fixed }}
              disabled={fixed}
              style={{ opacity: fixed ? 0.6 : 1 }}
              onPress={() =>
                onChange(selected ? value.filter((id) => id !== circle.id) : [...value, circle.id])
              }>
              <Card flat>
                <View style={styles.row}>
                  <CircleBadge emoji={circle.emoji} color={circle.color} size={40} />
                  <AppText variant="bodyBold" numberOfLines={1} style={styles.name}>
                    {circle.name}
                  </AppText>
                  <View
                    style={[
                      styles.checkbox,
                      {
                        borderColor: theme.outline,
                        backgroundColor: selected ? palette.leaf : theme.surfaceAlt,
                      },
                    ]}>
                    {selected ? (
                      <AppText variant="label" color={theme.onAccent}>
                        ✓
                      </AppText>
                    ) : null}
                  </View>
                </View>
              </Card>
            </Pressable>
          );
        })}
      </View>
      <AppText variant="small" soft>
        {value.length === 0 && locked.length === 0 ? `Private: only you see this ${what}.` : shared}
      </AppText>
    </>
  );
}

const styles = StyleSheet.create({
  circles: {
    gap: space.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  name: {
    flex: 1,
  },
  checkbox: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: border.width,
  },
});
