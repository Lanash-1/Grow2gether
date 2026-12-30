import { StyleSheet, View } from 'react-native';

import { Character } from '@/characters/character';
import type { CharacterKind } from '@/characters/types';
import { AppText } from '@/components/ui/app-text';
import type { AccentName } from '@/theme/tokens';

import type { CircleMember } from './api';

export type MemberStackProps = {
  members: CircleMember[];
  /** How many characters to draw before summarising the rest as "+N". */
  max?: number;
  size?: number;
};

/** A row of the members' characters, standing shoulder to shoulder. */
export function MemberStack({ members, max = 6, size = 40 }: MemberStackProps) {
  const shown = members.slice(0, max);
  const extra = members.length - shown.length;
  return (
    <View style={styles.row}>
      {shown.map((member) => (
        <View key={member.user_id} style={{ marginRight: -size * 0.18 }}>
          <Character
            kind={member.profile.character_kind as CharacterKind}
            color={member.profile.character_color as AccentName}
            size={size}
            animated={false}
            label={member.profile.character_name}
          />
        </View>
      ))}
      {extra > 0 ? (
        <AppText variant="label" soft style={{ marginLeft: size * 0.3 }}>
          +{extra}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
