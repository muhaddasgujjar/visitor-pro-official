import { useNetInfo } from '@react-native-community/netinfo';

/** True only when the device reports no connection; an unknown state counts as online. */
export function useIsOffline(): boolean {
  const { isConnected, isInternetReachable } = useNetInfo();
  return isConnected === false || isInternetReachable === false;
}
