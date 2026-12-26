/**
 * Public addresses, read when the site is built (see .env.example). While a store address is missing,
 * its buttons say "Coming soon" and lead nowhere; the QR code appears once there is a download link.
 */
const siteUrl = process.env.SITE_URL || 'http://localhost:3002';
const googlePlayUrl = process.env.GOOGLE_PLAY_URL || null;
/** The Android test app, offered only until the app is on Google Play. */
const apkUrl = googlePlayUrl ? null : process.env.ANDROID_APK_URL || null;

export const site = {
  name: 'Visitor Pro',
  title: 'Visitor Pro: visitor management for gates and front desks',
  description: 'Guards scan a QR pass in the app. Admins see who is on site, and every vehicle and item, from the web console.',
  url: siteUrl,
  consoleUrl: process.env.CONSOLE_URL || 'https://visitorpro-console.halyxtechnologies.com',
  appStoreUrl: process.env.APP_STORE_URL || null,
  googlePlayUrl,
  apkUrl,
  /** What the QR code opens on a phone. */
  downloadUrl: process.env.APP_DOWNLOAD_URL || (apkUrl && new URL(apkUrl, siteUrl).href),
};
