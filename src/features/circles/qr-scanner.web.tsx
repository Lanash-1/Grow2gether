import { AppText } from '@/components/ui/app-text';

export type QrScannerProps = {
  onCode: (code: string) => void;
};

/** Scanning is offered in the Android app only; the web app takes typed codes. */
export function QrScanner(_props: QrScannerProps) {
  return (
    <AppText variant="body" soft center>
      Scanning works in the Android app. Here, type the invite code instead.
    </AppText>
  );
}
