import { useNetInfo } from '@react-native-community/netinfo';

import { mockNetwork } from '@/mocks/mockFetch';

/** Turns the phone's connection off or on: what NetInfo reports and whether requests get through. */
export function setOnline(online: boolean): void {
  mockNetwork.online = online;
  (useNetInfo as jest.Mock).mockReturnValue({
    type: online ? 'wifi' : 'none',
    isConnected: online,
    isInternetReachable: online,
    details: null,
  });
}
