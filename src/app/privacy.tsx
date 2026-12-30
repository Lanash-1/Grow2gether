import { Link } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { useSession } from '@/features/auth/session';
import { PRIVACY_POLICY, PRIVACY_UPDATED } from '@/features/legal/privacy';
import { space } from '@/theme/tokens';

/** Who to write to about personal data. Set before the app is released. */
const CONTACT = process.env.EXPO_PUBLIC_CONTACT_EMAIL;

/** The privacy policy. Open to everyone, so it can be linked from a store listing. */
export default function PrivacyScreen() {
  const auth = useSession();

  return (
    <Screen
      title="Privacy"
      subtitle={`How Grow2gether handles your data. Last updated ${PRIVACY_UPDATED}.`}
      back={auth.status === 'signed_in' ? '/me' : '/'}>
      {PRIVACY_POLICY.map((section) => (
        <Card key={section.title}>
          <View style={styles.section}>
            <AppText variant="heading" accessibilityRole="header">
              {section.title}
            </AppText>
            {section.paragraphs?.map((text) => (
              <AppText key={text} variant="body" soft>
                {text}
              </AppText>
            ))}
            {section.points?.map((text) => (
              <View key={text} style={styles.point}>
                <AppText variant="body" soft>
                  •
                </AppText>
                <AppText variant="body" soft style={styles.pointText}>
                  {text}
                </AppText>
              </View>
            ))}
          </View>
        </Card>
      ))}

      <Card>
        <View style={styles.section}>
          <AppText variant="heading" accessibilityRole="header">
            Deleting your account
          </AppText>
          <AppText variant="body" soft>
            You can delete your account and everything in it yourself, in the app under Me or on
            the page below. No request or waiting is needed.
          </AppText>
          <Link href="/delete-account" asChild>
            <Button label="Delete account" tone="plain" />
          </Link>
        </View>
      </Card>

      {CONTACT ? (
        <Card>
          <View style={styles.section}>
            <AppText variant="heading" accessibilityRole="header">
              Questions
            </AppText>
            <AppText variant="body" soft selectable>
              Write to {CONTACT} about anything to do with your data.
            </AppText>
          </View>
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: space.md,
  },
  point: {
    flexDirection: 'row',
    gap: space.sm,
  },
  pointText: {
    flex: 1,
  },
});
