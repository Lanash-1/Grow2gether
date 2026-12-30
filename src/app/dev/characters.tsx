import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Character } from '@/characters/character';
import { MOODS, MOOD_LABELS, type Mood } from '@/characters/types';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { space, type AccentName } from '@/theme/tokens';

const COLORS: AccentName[] = ['leaf', 'sun', 'coral', 'sky', 'grape', 'pink'];

/** Development gallery for judging characters, colors and moods. */
export default function CharacterGallery() {
  const [mood, setMood] = useState<Mood>('idle');
  const [color, setColor] = useState<AccentName>('leaf');

  return (
    <Screen title="Characters" subtitle="Development gallery: every mood and color.">
      <Card>
        <View style={styles.stage}>
          <Character mood={mood} color={color} size={220} label="Sprout" />
          <AppText variant="heading">{MOOD_LABELS[mood]}</AppText>
        </View>
        <View style={styles.wrap}>
          {MOODS.map((m) => (
            <Button
              key={m}
              label={MOOD_LABELS[m]}
              tone={m === mood ? 'sun' : 'plain'}
              onPress={() => setMood(m)}
            />
          ))}
        </View>
      </Card>

      <Card>
        <AppText variant="heading">Colors</AppText>
        <View style={styles.wrap}>
          {COLORS.map((c) => (
            <View key={c} style={styles.cell}>
              <Character mood={mood} color={c} size={96} />
              <Button label={c} tone={c} onPress={() => setColor(c)} />
            </View>
          ))}
        </View>
      </Card>

      <Card>
        <AppText variant="heading">All moods, small and still</AppText>
        <View style={styles.wrap}>
          {MOODS.map((m) => (
            <View key={m} style={styles.cell}>
              <Character mood={m} color={color} size={56} animated={false} />
              <AppText variant="tiny" soft>
                {MOOD_LABELS[m]}
              </AppText>
            </View>
          ))}
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stage: {
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.xl,
  },
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: space.md,
    marginTop: space.md,
  },
  cell: {
    alignItems: 'center',
    gap: space.sm,
  },
});
