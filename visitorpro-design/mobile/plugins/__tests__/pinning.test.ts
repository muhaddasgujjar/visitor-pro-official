import type { ExpoConfig } from 'expo/config';

import { buildConfig } from '../../app.config';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const pinning = require('../withCertificatePinning') as {
  networkSecurityConfigXml: (p: { host: string; pins: string[]; expiration?: string }) => string;
  pinnedDomains: (p: { host: string; pins: string[] }) => Record<string, unknown>;
  checkProps: (p: { host: string; pins: string[]; expiration?: string }) => void;
};

const PIN_A = 'r/mIkG3eEpVdm+u/ko/cwxzOMo1bk4TyHIlByibiA5E=';
const PIN_B = 'YLh1dUR9y6Kja30RrAn7JKnbQG/uEtLMkBgFF2Fuihg=';
const base: ExpoConfig = { name: 'VisitorPro', slug: 'visitorpro', plugins: ['expo-router'] };

describe('certificate pinning (Milestone 8, PRD section 9)', () => {
  it('pins the API host on Android, with no clear-text traffic', () => {
    const xml = pinning.networkSecurityConfigXml({ host: 'api.visitorpro.example', pins: [PIN_A, PIN_B], expiration: '2027-12-31' });
    expect(xml).toContain('<base-config cleartextTrafficPermitted="false" />');
    expect(xml).toContain('<domain includeSubdomains="false">api.visitorpro.example</domain>');
    expect(xml).toContain('<pin-set expiration="2027-12-31">');
    expect(xml).toContain(`<pin digest="SHA-256">${PIN_A}</pin>`);
    expect(xml).toContain(`<pin digest="SHA-256">${PIN_B}</pin>`);
  });

  it('pins the API host on iOS through App Transport Security', () => {
    expect(pinning.pinnedDomains({ host: 'api.visitorpro.example', pins: [PIN_A, PIN_B] })).toEqual({
      'api.visitorpro.example': { NSIncludesSubdomains: false, NSPinnedCAIdentities: [{ 'SPKI-SHA256-BASE64': PIN_A }, { 'SPKI-SHA256-BASE64': PIN_B }] },
    });
  });

  it('refuses a single pin, a malformed pin, or a bad host', () => {
    expect(() => pinning.checkProps({ host: 'api.visitorpro.example', pins: [PIN_A] })).toThrow(/at least two pins/);
    expect(() => pinning.checkProps({ host: 'api.visitorpro.example', pins: [PIN_A, 'sha256/abc'] })).toThrow(/not a base64 SHA-256/);
    expect(() => pinning.checkProps({ host: 'api.visitorpro.example/x', pins: [PIN_A, PIN_B] })).toThrow(/bad host/);
  });
});

describe('build configuration', () => {
  it('a development build needs nothing and is not pinned (the dev server is plain http)', () => {
    const config = buildConfig(base, {});
    expect(config.name).toBe('VisitorPro (development)');
    expect(config.plugins).toEqual(['expo-router']);
  });

  it('a test build installs next to the app from the store', () => {
    const app = { ...base, android: { package: 'com.visitorpro.app', versionCode: 1 } };
    expect(buildConfig(app, { EXPO_PUBLIC_APP_ENV: 'preview' }).android).toEqual({ package: 'com.visitorpro.app.preview', versionCode: 1 });
    expect(buildConfig(app, {}).android?.package).toBe('com.visitorpro.app');
  });

  it('a production build needs the HTTPS API and two pins', () => {
    expect(() => buildConfig(base, { EXPO_PUBLIC_APP_ENV: 'production' })).toThrow(/EXPO_PUBLIC_API_URL/);
    expect(() => buildConfig(base, { EXPO_PUBLIC_APP_ENV: 'production', EXPO_PUBLIC_API_URL: 'http://api.visitorpro.example' })).toThrow(/https/);
    expect(() => buildConfig(base, { EXPO_PUBLIC_APP_ENV: 'production', EXPO_PUBLIC_API_URL: 'https://api.visitorpro.example', API_CERT_PINS: PIN_A })).toThrow(/API_CERT_PINS/);
    const config = buildConfig(base, { EXPO_PUBLIC_APP_ENV: 'production', EXPO_PUBLIC_API_URL: 'https://api.visitorpro.example/v1', API_CERT_PINS: `${PIN_A}, ${PIN_B}`, API_CERT_PINS_EXPIRE: '2027-12-31' });
    expect(config.name).toBe('VisitorPro');
    expect(config.plugins).toContainEqual(['./plugins/withCertificatePinning', { host: 'api.visitorpro.example', pins: [PIN_A, PIN_B], expiration: '2027-12-31' }]);
  });
});
