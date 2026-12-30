import createQr from 'qrcode-generator';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { border, palette, radius } from '@/theme/tokens';

export type QrCodeProps = {
  value: string;
  size?: number;
};

/** Empty margin around the code, in modules. Scanners need at least four. */
const QUIET = 4;

/**
 * A QR code drawn as one SVG path. It is always dark on white, whatever the
 * theme, because scanners expect that.
 */
export function QrCode({ value, size = 220 }: QrCodeProps) {
  const qr = createQr(0, 'M');
  qr.addData(value);
  qr.make();

  const count = qr.getModuleCount();
  let path = '';
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (qr.isDark(row, col)) path += `M${col + QUIET} ${row + QUIET}h1v1h-1z`;
    }
  }
  const box = count + QUIET * 2;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="QR code for the invite link"
      style={{
        width: size,
        height: size,
        overflow: 'hidden',
        borderRadius: radius.md,
        borderWidth: border.width,
        borderColor: palette.ink,
        backgroundColor: '#FFFFFF',
      }}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${box} ${box}`}>
        <Path d={path} fill={palette.ink} />
      </Svg>
    </View>
  );
}
