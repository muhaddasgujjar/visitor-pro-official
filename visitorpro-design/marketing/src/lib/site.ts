/**
 * Public addresses, read when the site is built (see .env.example). While a store address is missing,
 * its buttons say "Coming soon" and lead nowhere; the QR code appears once there is a download link.
 */
export const site = {
  name: 'Visitor Pro',
  title: 'Visitor Pro: visitor management for gates and front desks',
  description: 'Guards scan a QR pass in the app. Admins see who is on site, and every vehicle and item, from the web console.',
  url: process.env.SITE_URL || 'http://localhost:3002',
  consoleUrl: process.env.CONSOLE_URL || 'https://visitorpro.halyxtechnologies.com',
  appStoreUrl: process.env.APP_STORE_URL || null,
  googlePlayUrl: process.env.GOOGLE_PLAY_URL || null,
  downloadUrl: process.env.APP_DOWNLOAD_URL || null,
};
