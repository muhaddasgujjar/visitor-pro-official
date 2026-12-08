import { renderHook } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { screenCaptureMock } from '../../../test/nativeMocks';
import { useSecureScreen } from '../secureScreen';

const realOS = Platform.OS;
const setOS = (os: typeof Platform.OS) => Object.defineProperty(Platform, 'OS', { value: os, configurable: true });

afterEach(() => {
  setOS(realOS);
  jest.clearAllMocks();
});

describe('useSecureScreen (rule 2)', () => {
  it('Android: blocks screenshots while the screen is open, then allows them again', async () => {
    setOS('android');
    const view = await renderHook(() => useSecureScreen());
    expect(screenCaptureMock.preventScreenCaptureAsync).toHaveBeenCalledWith('id-data');
    await view.unmount();
    expect(screenCaptureMock.allowScreenCaptureAsync).toHaveBeenCalledWith('id-data');
    expect(screenCaptureMock.enableAppSwitcherProtectionAsync).not.toHaveBeenCalled();
  });

  it('iOS: only blurs the app-switcher preview; no screenshot blocking, which steals keyboard focus', async () => {
    setOS('ios');
    const view = await renderHook(() => useSecureScreen());
    expect(screenCaptureMock.enableAppSwitcherProtectionAsync).toHaveBeenCalledWith(1);
    expect(screenCaptureMock.preventScreenCaptureAsync).not.toHaveBeenCalled();
    expect(screenCaptureMock.usePreventScreenCapture).not.toHaveBeenCalled();
    await view.unmount();
    expect(screenCaptureMock.disableAppSwitcherProtectionAsync).toHaveBeenCalled();
  });
});
