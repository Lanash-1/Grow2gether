import { Pressable, StyleSheet, View } from 'react-native';

import { Character } from '@/characters/character';
import { CHARACTERS } from '@/characters/defs';
import { CHARACTER_KINDS, type CharacterKind, type Mood } from '@/characters/types';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { ColorSwatches } from '@/components/ui/color-swatches';
import { border, radius, space, type AccentName } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export type BuddyEditorProps = {
  kind: CharacterKind;
  color: AccentName;
  onKindChange: (kind: CharacterKind) => void;
  onColorChange: (color: AccentName) => void;
  /** What the big buddy on show is feeling. */
  mood?: Mood;
  /** The buddy's own name, read out with it. */
  name?: string;
};

/** A buddy on show above the cast and the colors it can be changed to. */
export function BuddyEditor({
  kind,
  color,
  onKindChange,
  onColorChange,
  mood = 'idle',
  name,
}: BuddyEditorProps) {
  const theme = useTheme();
  const def = CHARACTERS[kind];

  return (
    <Card>
      <View style={styles.root}>
        <View style={styles.stage}>
          <Character kind={kind} color={color} mood={mood} size={170} label={name || def.name} />
          <View style={styles.about}>
            <AppText variant="heading" center>
              {def.name}
            </AppText>
            <AppText variant="small" soft center>
              {def.blurb}
            </AppText>
          </View>
        </View>

        <View style={styles.cast} accessibilityRole="radiogroup" accessibilityLabel="Character">
          {CHARACTER_KINDS.map((option) => {
            const selected = option === kind;
            return (
              <Pressable
                key={option}
                accessibilityRole="radio"
                accessibilityLabel={CHARACTERS[option].name}
                accessibilityState={{ selected }}
                onPress={() => onKindChange(option)}
                style={[
                  styles.option,
                  {
                    backgroundColor: selected ? theme.surfaceAlt : 'transparent',
                    borderColor: selected ? theme.text : 'transparent',
                  },
                ]}>
                <Character kind={option} color={color} size={52} animated={false} />
              </Pressable>
            );
          })}
        </View>

        <ColorSwatches value={color} onChange={onColorChange} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  root: {
    alignItems: 'center',
    gap: space.lg,
    paddingVertical: space.sm,
  },
  stage: {
    alignItems: 'center',
    gap: space.sm,
  },
  about: {
    gap: space.xs,
  },
  cast: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: space.sm,
    // Four to a row, so the eight sit in two even rows.
    maxWidth: 4 * 68 + 3 * space.sm,
  },
  option: {
    width: 68,
    height: 68,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: border.width,
  },
});
