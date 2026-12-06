/**
 * Certificate pinning for the API host (Milestone 8, PRD section 9: "TLS 1.2 or higher; certificate
 * pinning in the mobile app"). Native, so it covers every request the app makes to that host:
 *
 * - Android: res/xml/network_security_config.xml with a <pin-set>, and no clear-text traffic.
 * - iOS: NSAppTransportSecurity > NSPinnedDomains with NSPinnedCAIdentities (iOS 14+).
 *
 * Pins are base64 SHA-256 hashes of the SubjectPublicKeyInfo of the issuing CA (and a backup), so a
 * renewed server certificate from the same CA keeps working. Two or more pins are required.
 */
const fs = require('fs');
const path = require('path');
const { AndroidConfig, withAndroidManifest, withDangerousMod, withInfoPlist } = require('expo/config-plugins');

const PIN = /^[A-Za-z0-9+/]{43}=$/;

function checkProps({ host, pins, expiration }) {
  if (!host || !/^[a-z0-9.-]+$/i.test(host)) throw new Error(`Certificate pinning: bad host "${host}"`);
  if (!Array.isArray(pins) || pins.length < 2) throw new Error('Certificate pinning: give at least two pins (current and backup)');
  for (const pin of pins) if (!PIN.test(pin)) throw new Error(`Certificate pinning: "${pin}" is not a base64 SHA-256 hash`);
  if (expiration && !/^\d{4}-\d{2}-\d{2}$/.test(expiration)) throw new Error('Certificate pinning: expiration must be YYYY-MM-DD');
}

/** The Android network security config. */
function networkSecurityConfigXml({ host, pins, expiration }) {
  const exp = expiration ? ` expiration="${expiration}"` : '';
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<network-security-config>',
    '  <base-config cleartextTrafficPermitted="false" />',
    '  <domain-config cleartextTrafficPermitted="false">',
    `    <domain includeSubdomains="false">${host}</domain>`,
    `    <pin-set${exp}>`,
    ...pins.map((p) => `      <pin digest="SHA-256">${p}</pin>`),
    '    </pin-set>',
    '  </domain-config>',
    '</network-security-config>',
    '',
  ].join('\n');
}

/** The iOS App Transport Security entry. */
function pinnedDomains({ host, pins }) {
  return {
    [host]: {
      NSIncludesSubdomains: false,
      NSPinnedCAIdentities: pins.map((p) => ({ 'SPKI-SHA256-BASE64': p })),
    },
  };
}

const withCertificatePinning = (config, props) => {
  checkProps(props);
  config = withDangerousMod(config, [
    'android',
    async (c) => {
      const res = await AndroidConfig.Paths.getResourceFolderAsync(c.modRequest.projectRoot);
      const dir = path.join(res, 'xml');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'network_security_config.xml'), networkSecurityConfigXml(props));
      return c;
    },
  ]);
  config = withAndroidManifest(config, (c) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults);
    app.$['android:networkSecurityConfig'] = '@xml/network_security_config';
    return c;
  });
  config = withInfoPlist(config, (c) => {
    const ats = c.modResults.NSAppTransportSecurity ?? {};
    c.modResults.NSAppTransportSecurity = { ...ats, NSAllowsArbitraryLoads: false, NSPinnedDomains: { ...(ats.NSPinnedDomains ?? {}), ...pinnedDomains(props) } };
    return c;
  });
  return config;
};

module.exports = withCertificatePinning;
module.exports.networkSecurityConfigXml = networkSecurityConfigXml;
module.exports.pinnedDomains = pinnedDomains;
module.exports.checkProps = checkProps;
