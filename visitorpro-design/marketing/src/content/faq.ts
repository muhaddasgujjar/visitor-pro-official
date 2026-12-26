import type { Faq } from '~/lib/seo';
import { site } from '~/lib/site';

const phones = site.googlePlayUrl
  ? 'The app is on Google Play for Android 7 or later.'
  : site.apkUrl
    ? 'A test version for Android 7 or later can be downloaded from this page.'
    : 'The Android app is on its way.';

/**
 * Checked against the product (mobile/src/offline/gateList.ts, backend/src/passes, equipment, emergency,
 * reports): change an answer when they change.
 */
export const homeFaqs: Faq[] = [
  {
    q: 'What is VisitorPro?',
    a: 'VisitorPro is visitor management software by Halyx Technologies. It replaces the paper register at a gate or front desk: staff register or invite visitors, each visitor gets a QR gate pass, and guards scan it at the way in and out. It has a mobile app for the gate and a web console for reception and administrators.',
  },
  {
    q: 'How does visitor check-in and check-out work?',
    a: 'Staff invite a visitor ahead of time or register them on arrival. The visitor receives a QR pass. The guard scans it, sees whether it is valid, and checks the visitor in with one tap; the time, gate and guard are recorded. Scanning the same pass on the way out checks the visitor out.',
  },
  {
    q: 'Do visitors need to install an app or make an account?',
    a: 'No. The pass opens as a web page or arrives by email. Staff can send it by WhatsApp, SMS or email. If the QR code cannot be read, the guard can type the one-time code instead.',
  },
  {
    q: 'Does it work without internet?',
    a: 'Yes, at the gate. While it is online, the app saves the list of current passes on the guard’s phone. Without a connection it checks scans against that list, keeps check-ins and check-outs in a queue, and sends them when the network is back. One-time codes, and passes issued after the last update, need a connection.',
  },
  {
    q: 'Can it track vehicles and equipment?',
    a: 'Yes. An equipment pass records the driver, number plate, people in the vehicle and every item with its quantity. At the exit the guard counts the items again. If something is missing, the pass is marked as an issue and administrators are alerted.',
  },
  {
    q: 'What happens in an emergency?',
    a: 'An administrator or guard starts a roll call. The app lists everyone who is checked in, and staff mark each person as safe. The list works from the last saved copy if the network is down, and it can be exported.',
  },
  {
    q: 'What reports are there?',
    a: 'Administrators see visitors by hour, day and week for today, the last 7 days and the last 30 days, compared with the period before. Reports can be saved as PDF or emailed on a schedule, and the visitor list can be exported as a CSV file.',
  },
  {
    q: 'How are ID numbers protected?',
    a: 'ID numbers are encrypted with a separate key for each organization and hidden in every list. Showing a full number is a separate step, and it is written to an audit log that cannot be edited. ID photos are deleted automatically after the period the organization chooses.',
  },
  {
    q: 'Which phones and computers does it run on?',
    a: `${phones} The iPhone app is not published yet. The web console runs in a browser on any computer, tablet or phone.`,
  },
];
