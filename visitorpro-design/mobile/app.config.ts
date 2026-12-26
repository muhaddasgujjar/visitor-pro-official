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
 * - Google sign-in (optional; without it the button says it is not set up): EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID
 *   (the Web OAuth client; also in the API's GOOGLE_CLIENT_IDS), EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID and
 *   GOOGLE_IOS_URL_SCHEME (the iOS client ID reversed: com.googleusercontent.apps.<id>), which adds
 *   the native sign-in module's config plugin. Expo Go cannot run it; a development build can.
 */
type BuildEnv = Partial<Record<'EXPO_PUBLIC_APP_ENV' | 'EXPO_PUBLIC_API_URL' | 'API_CERT_PINS' | 'API_CERT_PINS_EXPIRE' | 'GOOGLE_IOS_URL_SCHEME', string>>;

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
  if (env.GOOGLE_IOS_URL_SCHEME) {
    plugins.push(['@react-native-google-signin/google-signin', { iosUrlScheme: env.GOOGLE_IOS_URL_SCHEME }]);
  }
  // The test build is its own app on the phone. It is signed with another key than the one from the store,
  // and with the same id Android would refuse to install the store's app over it.
  const android = appEnv === 'preview' && config.android?.package ? { ...config.android, package: `${config.android.package}.preview` } : config.android;
  return {
    ...config,
    android,
    name: appEnv === 'production' ? 'VisitorPro' : `VisitorPro (${appEnv})`,
    slug: config.slug ?? 'visitorpro',
    plugins,
  };
}

export default ({ config }: ConfigContext): ExpoConfig => buildConfig(config as ExpoConfig, process.env as BuildEnv);
