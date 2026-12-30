import { onlineManager } from '@tanstack/react-query';
import * as Network from 'expo-network';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

// TanStack Query holds back requests while there is no connection. Browsers
// tell it themselves when the connection comes and goes; on a phone the
// network state does.
if (Platform.OS !== 'web') {
  onlineManager.setEventListener((setOnline) => {
    // Only "no network at all" counts as offline. A network that the phone
    // could not confirm reaches the internet may still reach our servers, so
    // requests are tried there and simply fail if it does not.
    const report = (state: Network.NetworkState) => setOnline(state.isConnected !== false);
    Network.getNetworkStateAsync()
      .then(report)
      .catch(() => {});
    const subscription = Network.addNetworkStateListener(report);
    return () => subscription.remove();
  });
}

/** Whether the device has a connection, as far as it can tell. */
export function useIsOnline(): boolean {
  return useSyncExternalStore(
    (onChange) => onlineManager.subscribe(onChange),
    () => onlineManager.isOnline(),
    () => true,
  );
}
