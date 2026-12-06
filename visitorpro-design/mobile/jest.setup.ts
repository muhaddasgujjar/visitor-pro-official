// Built-in matchers (toBeOnTheScreen, toBeDisabled ...) load with any import from the library.
import '@testing-library/react-native';

jest.mock('expo-secure-store', () => jest.requireActual('./test/secureStoreMock'));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () => jest.requireActual('@react-native-community/netinfo/jest/netinfo-mock.js'));
// The native UUID generator is not available in Jest; Node's gives the same format.
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual<typeof import('crypto')>('crypto').randomUUID() }));
// Native modules of Milestone 3: camera, screen capture, image re-encoding and files.
jest.mock('expo-camera', () => jest.requireActual('./test/nativeMocks').expoCameraMock);
jest.mock('expo-screen-capture', () => jest.requireActual('./test/nativeMocks').screenCaptureMock);
jest.mock('expo-image-manipulator', () => ({ ImageManipulator: { manipulate: jest.fn() }, SaveFormat: { JPEG: 'jpeg', PNG: 'png' } }));
jest.mock('expo-file-system', () => jest.requireActual('./test/fileSystemMock'));
// The device photo pipeline is replaced by a stand-in that returns a small JPEG.
jest.mock('@/lib/photo', () => ({
  ...jest.requireActual('@/lib/photo'),
  compressPhoto: jest.fn(async (uri: string) => ({ uri: uri.replace('.jpg', '-small.jpg'), size: 120_000 })),
  readPhoto: jest.fn(async () => new Blob(['jpeg'], { type: 'image/jpeg' })),
  keepPhoto: jest.fn(async (uri: string) => uri.replace('file:///camera/', 'file:///documents/pending-photos/')),
  dropPhoto: jest.fn(),
}));
// The offline queue's SQLite, on Node's built-in SQLite.
jest.mock('expo-sqlite', () => jest.requireActual('./test/sqliteMock'));
// Milestone 5: push notifications, device info and the share sheet.
jest.mock('expo-notifications', () => jest.requireActual('./test/notificationsMock').notificationsMock);
jest.mock('expo-device', () => ({ isDevice: true, osName: 'Android' }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(async () => true), shareAsync: jest.fn(async () => undefined) }));
// Milestone 7: copying the join code.
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
// Milestone 8: crash reporting. The SDK's native side is not in Jest; tests check what would be sent.
jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  setUser: jest.fn(),
  setTag: jest.fn(),
  captureException: jest.fn(),
  wrap: (c: unknown) => c,
}));
