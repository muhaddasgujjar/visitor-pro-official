import { forwardRef, useImperativeHandle, useState } from 'react';
import { View } from 'react-native';

/** Camera permission the next render will see; tests set it before opening the screen. */
type Permission = { granted: boolean; status: 'granted' | 'denied' | 'undetermined'; canAskAgain: boolean };
export const camera: { permission: Permission; pictures: number } = {
  permission: { granted: true, status: 'granted', canAskAgain: true },
  pictures: 0,
};
/** The QR the camera "sees": calls the mounted camera's handler like the native scanner would. */
const scanner: { onScanned?: (r: { type: string; data: string }) => void } = {};
export function showQr(data: string): boolean {
  if (!scanner.onScanned) return false;
  scanner.onScanned({ type: 'qr', data });
  return true;
}

export function setCameraPermission(next: Permission['status'], canAskAgain = true) {
  camera.permission = { granted: next === 'granted', status: next, canAskAgain };
}

export const expoCameraMock = {
  useCameraPermissions: () => {
    const [p, setP] = useState(camera.permission);
    return [p, async () => (setP(camera.permission), camera.permission), async () => camera.permission] as const;
  },
  CameraView: forwardRef(function CameraView(props: { testID?: string; onBarcodeScanned?: (r: { type: string; data: string }) => void }, ref) {
    useImperativeHandle(ref, () => ({ takePictureAsync: async () => ({ uri: `file:///camera/shot-${++camera.pictures}.jpg`, width: 3000, height: 4000 }) }));
    // The mounted camera's barcode handler (undefined while the screen pauses scanning).
    scanner.onScanned = props.onBarcodeScanned;
    return <View testID={props.testID} />;
  }),
};

/** Screen capture: tests read these to check rule 2. */
export const screenCaptureMock = {
  usePreventScreenCapture: jest.fn(),
  preventScreenCaptureAsync: jest.fn(async (_key?: string) => undefined),
  allowScreenCaptureAsync: jest.fn(async (_key?: string) => undefined),
  enableAppSwitcherProtectionAsync: jest.fn(async () => undefined),
  disableAppSwitcherProtectionAsync: jest.fn(async () => undefined),
};
