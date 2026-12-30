import { Link, useRouter } from 'expo-router';
import { ScanLine } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { normalizeInviteCode } from '@/features/circles/invite';
import { space } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export default function JoinCircleScreen() {
  const theme = useTheme();
  const router = useRouter();
  const [text, setText] = useState('');
  const code = normalizeInviteCode(text);
  const complete = code.length === 8;

  const open = () => complete && router.push(`/join/${code}`);

  return (
    <Screen title="Join a circle" subtitle="Use the code from a friend's invite." back="/circles">
      <TextField
        label="Invite code"
        placeholder="ABCD 2345"
        value={text}
        onChangeText={setText}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={12}
        returnKeyType="go"
        onSubmitEditing={open}
        hint="Eight letters and numbers. Spaces and dashes do not matter."
      />
      <Button label="Find circle" size="lg" block disabled={!complete} onPress={open} />

      {Platform.OS !== 'web' ? (
        <View style={styles.scan}>
          <AppText variant="body" soft center>
            Standing next to them?
          </AppText>
          <Link href="/circles/scan" asChild>
            <Button
              label="Scan their QR code"
              tone="sky"
              center
              icon={<ScanLine size={20} color={theme.onAccent} strokeWidth={2.5} />}
            />
          </Link>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  scan: {
    alignItems: 'center',
    gap: space.md,
    marginTop: space.lg,
  },
});
