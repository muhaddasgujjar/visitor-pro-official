import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Dynamic config on top of app.json (Milestone 8). A production build must talk to the real API over
 * HTTPS with certificate pinning (PRD section 9, transport): it fails here, at build time, instead of
 * shipping the mock server or an unpinned app. These are EAS environment variables, never committed:
 *
 * - EXPO_PUBLIC_API_URL: the API, https://
 * - API_CERT_PINS: comma-separated base64 SHA-256 SPKI hashes of the issuing CA and a backup (2 or more)
 * - API_CERT_PINS_EXPIRE: optional YYYY-MM-DD after which Android stops enforcing the pins
 * - EXPO_PUBLIC_SENTRY_DSN: optional crash reporting
 */
type BuildEnv = Partial<Record<'EXPO_PUBLIC_APP_ENV' | 'EXPO_PUBLIC_API_URL' | 'API_CERT_PINS' | 'API_CERT_PINS_EXPIRE', string>>;

export function buildConfig(config: ExpoConfig, env: BuildEnv): ExpoConfig {
  const appEnv = env.EXPO_PUBLIC_APP_ENV ?? 'development';
  const apiUrl = env.EXPO_PUBLIC_API_URL;
  const pins = (env.API_CERT_PINS ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (appEnv === 'production') {
    if (!apiUrl?.startsWith('https://')) throw new Error('Production builds need EXPO_PUBLIC_API_URL set to an https:// address (EAS environment variable).');
    if (pins.length < 2) throw new Error('Production builds need API_CERT_PINS: two or more certificate pins for the API (EAS environment variable).');
  }
  const plugins = [...(config.plugins ?? [])];
  if (apiUrl && pins.length > 0) {
    plugins.push(['./plugins/withCertificatePinning', { host: new URL(apiUrl).hostname, pins, expiration: env.API_CERT_PINS_EXPIRE }]);
  }
  return {
    ...config,
    name: appEnv === 'production' ? 'VisitorPro' : `VisitorPro (${appEnv})`,
    slug: config.slug ?? 'visitorpro',
    plugins,
  };
}

export default ({ config }: ConfigContext): ExpoConfig => buildConfig(config as ExpoConfig, process.env as BuildEnv);
