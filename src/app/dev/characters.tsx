import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Character } from '@/characters/character';
import { CHARACTERS } from '@/characters/defs';
import {
  CHARACTER_KINDS,
  MOODS,
  MOOD_LABELS,
  type CharacterKind,
  type Mood,
} from '@/characters/types';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { space, type AccentName } from '@/theme/tokens';

const COLORS: AccentName[] = ['leaf', 'sun', 'coral', 'sky', 'grape', 'pink'];

/** Development gallery for judging characters, colors and moods. */
export default function CharacterGallery() {
  const [kind, setKind] = useState<CharacterKind>('sprout');
  const [mood, setMood] = useState<Mood>('idle');
  const [color, setColor] = useState<AccentName>('leaf');

  return (
    <Screen title="Characters" subtitle="Development gallery: every character, mood and color.">
      <Card>
        <View style={styles.stage}>
          <Character kind={kind} mood={mood} color={color} size={220} label={CHARACTERS[kind].name} />
          <AppText variant="heading">
            {CHARACTERS[kind].name} · {MOOD_LABELS[mood]}
          </AppText>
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
        <AppText variant="heading">The cast</AppText>
        <View style={styles.wrap}>
          {CHARACTER_KINDS.map((k) => (
            <View key={k} style={styles.cell}>
              <Character kind={k} mood={mood} color={color} size={110} />
              <Button
                label={CHARACTERS[k].name}
                tone={k === kind ? 'sun' : 'plain'}
                onPress={() => setKind(k)}
              />
            </View>
          ))}
        </View>
      </Card>

      <Card>
        <AppText variant="heading">In their own colors, small and still</AppText>
        <View style={styles.wrap}>
          {CHARACTER_KINDS.map((k) => (
            <View key={k} style={styles.cell}>
              <Character kind={k} size={56} animated={false} />
              <AppText variant="tiny" soft>
                {CHARACTERS[k].name}
              </AppText>
            </View>
          ))}
        </View>
      </Card>

      <Card>
        <AppText variant="heading">Colors</AppText>
        <View style={styles.wrap}>
          {COLORS.map((c) => (
            <View key={c} style={styles.cell}>
              <Character kind={kind} mood={mood} color={c} size={96} />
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
              <Character kind={kind} mood={m} color={color} size={56} animated={false} />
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
