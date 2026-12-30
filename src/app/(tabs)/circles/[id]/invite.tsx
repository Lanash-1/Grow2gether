import { useLocalSearchParams } from 'expo-router';
import { Copy, Share2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { useCircle } from '@/features/circles/api';
import { CircleUnavailable } from '@/features/circles/circle-unavailable';
import { formatInviteCode, inviteLink } from '@/features/circles/invite';
import { QrCode } from '@/features/circles/qr-code';
import { copyText, shareInvite } from '@/features/circles/share-invite';
import { fonts, space } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export default function InviteScreen() {
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { circle, isPending } = useCircle(id);
  const [notice, setNotice] = useState<string | null>(null);

  if (isPending) return <Screen title="" back="/circles" />;
  if (!circle) return <CircleUnavailable />;

  const { name, invite_code: code } = circle;

  async function share() {
    try {
      const result = await shareInvite(name, code);
      setNotice(result === 'copied' ? 'Invite copied. Paste it into a message.' : null);
    } catch {
      setNotice('Could not open the share sheet. Copy the code instead.');
    }
  }

  async function copy() {
    const copied = await copyText(code).catch(() => false);
    setNotice(copied ? 'Code copied.' : 'Could not copy. Type the code out instead.');
  }

  return (
    <Screen
      title="Invite people"
      subtitle={`Anyone with this code can join ${name}.`}
      back={`/circles/${circle.id}`}>
      <Card>
        <View style={styles.content}>
          <QrCode value={inviteLink(code)} size={220} />
          <AppText variant="small" soft center>
            They can scan this from Circles, Join with a code, Scan.
          </AppText>
          <View style={styles.code}>
            <AppText variant="label" soft center>
              Invite code
            </AppText>
            <AppText
              selectable
              center
              accessibilityLabel={`Invite code ${code.split('').join(' ')}`}
              style={[styles.codeText, { color: theme.text }]}>
              {formatInviteCode(code)}
            </AppText>
          </View>
          <View style={styles.actions}>
            <Button
              label="Share invite"
              icon={<Share2 size={20} color={theme.onAccent} strokeWidth={2.5} />}
              onPress={share}
            />
            <Button
              label="Copy code"
              tone="plain"
              icon={<Copy size={20} color={theme.text} strokeWidth={2.5} />}
              onPress={copy}
            />
          </View>
          {notice ? (
            <AppText variant="small" soft center accessibilityLiveRegion="polite">
              {notice}
            </AppText>
          ) : null}
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    alignItems: 'center',
    gap: space.lg,
    paddingVertical: space.sm,
  },
  code: {
    gap: space.xs,
  },
  codeText: {
    fontFamily: fonts.display,
    fontSize: 34,
    lineHeight: 42,
    letterSpacing: 3,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: space.md,
  },
});
