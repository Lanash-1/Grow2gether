import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { border, palette, radius, space } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import { inviteCodeFromScan } from './invite';

export type QrScannerProps = {
  /** Called once, with the invite code from the first valid QR code seen. */
  onCode: (code: string) => void;
};

/** Camera view that looks for a circle invite QR code. */
export function QrScanner({ onCode }: QrScannerProps) {
  const theme = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [unrecognised, setUnrecognised] = useState(false);
  const found = useRef(false);

  if (!permission) return null;

  if (!permission.granted) {
    return (
      <View style={styles.ask}>
        <AppText variant="body" soft center>
          Scanning an invite needs the camera. Nothing is recorded or stored.
        </AppText>
        {permission.canAskAgain ? (
          <Button label="Allow camera" center onPress={requestPermission} />
        ) : (
          <Button label="Open settings" tone="sky" center onPress={() => Linking.openSettings()} />
        )}
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <View style={[styles.frame, { borderColor: theme.outline }]}>
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={({ data }) => {
            if (found.current) return;
            const code = inviteCodeFromScan(data);
            if (code) {
              found.current = true;
              onCode(code);
            } else {
              setUnrecognised(true);
            }
          }}
        />
      </View>
      <AppText
        variant="body"
        center
        soft={!unrecognised}
        color={unrecognised ? palette.coralDeep : undefined}>
        {unrecognised
          ? 'That QR code is not a Grow2gether invite.'
          : 'Point the camera at the QR code on your friend\'s invite screen.'}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    alignItems: 'center',
    gap: space.lg,
  },
  ask: {
    alignItems: 'center',
    gap: space.lg,
    paddingVertical: space.xl,
  },
  frame: {
    width: '100%',
    maxWidth: 360,
    aspectRatio: 1,
    overflow: 'hidden',
    borderRadius: radius.lg,
    borderWidth: border.width,
    backgroundColor: '#000000',
  },
});
