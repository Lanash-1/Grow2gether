import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ColorSwatches } from '@/components/ui/color-swatches';
import { TextField } from '@/components/ui/text-field';
import { border, palette, radius, space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import type { CircleDetails } from './api';
import { CircleBadge } from './circle-badge';

const EMOJI = [
  '🌱', '💪', '🏃', '📚', '🧘', '🥗', '💧', '🎯',
  '🔥', '⭐', '🏡', '❤️', '🎨', '🎸', '💼', '🧠',
  '🚴', '🏊', '⚽', '🛌', '☀️', '🌙', '🐶', '🍀',
];

export type CircleFormProps = {
  initial?: CircleDetails;
  submitLabel: string;
  busy?: boolean;
  error?: string | null;
  onSubmit: (details: CircleDetails) => void;
};

/** Name, emoji and color of a circle; used to create one and to edit one. */
export function CircleForm({ initial, submitLabel, busy, error, onSubmit }: CircleFormProps) {
  const theme = useTheme();
  const [name, setName] = useState(initial?.name ?? '');
  const [emoji, setEmoji] = useState(initial?.emoji ?? EMOJI[0]);
  const [color, setColor] = useState<AccentName>(initial?.color ?? 'leaf');

  const canSubmit = name.trim().length > 0 && !busy;
  const submit = () => canSubmit && onSubmit({ name: name.trim(), emoji, color });

  return (
    <View style={styles.root}>
      <Card>
        <View style={styles.preview}>
          <CircleBadge emoji={emoji} color={color} size={84} />
          <AppText variant="title" center numberOfLines={2}>
            {name.trim() || 'Your circle'}
          </AppText>
        </View>
      </Card>

      <TextField
        label="Circle name"
        placeholder="Gym crew, Family, Us two..."
        value={name}
        onChangeText={setName}
        maxLength={40}
        autoCapitalize="sentences"
        returnKeyType="done"
        onSubmitEditing={submit}
      />

      <View style={styles.group}>
        <AppText variant="label">Emoji</AppText>
        <View style={styles.emojiGrid} accessibilityRole="radiogroup">
          {EMOJI.map((item) => {
            const selected = item === emoji;
            return (
              <Pressable
                key={item}
                accessibilityRole="radio"
                accessibilityLabel={item}
                accessibilityState={{ selected }}
                onPress={() => setEmoji(item)}
                style={[
                  styles.emoji,
                  {
                    backgroundColor: selected ? theme.surface : 'transparent',
                    borderColor: selected ? theme.outline : 'transparent',
                  },
                ]}>
                <Text style={styles.emojiText} allowFontScaling={false}>
                  {item}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.group}>
        <AppText variant="label">Color</AppText>
        <ColorSwatches value={color} onChange={setColor} />
      </View>

      {error ? (
        <AppText variant="small" center color={palette.coralDeep} accessibilityRole="alert">
          {error}
        </AppText>
      ) : null}

      <Button label={submitLabel} size="lg" block disabled={!canSubmit} onPress={submit} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: space.xl,
  },
  preview: {
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
  },
  group: {
    gap: space.sm,
  },
  emojiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.xs,
  },
  emoji: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: border.width,
  },
  emojiText: {
    fontSize: 26,
    lineHeight: 34,
  },
});
