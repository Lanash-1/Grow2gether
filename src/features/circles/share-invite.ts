import * as Clipboard from 'expo-clipboard';
import { Platform, Share } from 'react-native';

import { inviteMessage } from './invite';

/**
 * Hands the invite to the system share sheet. Browsers without one get the
 * invite copied instead. Resolves to what happened, so the screen can say so.
 */
export async function shareInvite(circleName: string, code: string): Promise<'shared' | 'copied'> {
  const message = inviteMessage(circleName, code);

  if (Platform.OS !== 'web') {
    await Share.share({ message });
    return 'shared';
  }
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ text: message });
      return 'shared';
    } catch {
      // The person closed the share sheet, or the browser refused; copy instead.
    }
  }
  await Clipboard.setStringAsync(message);
  return 'copied';
}

export function copyText(text: string): Promise<boolean> {
  return Clipboard.setStringAsync(text);
}
