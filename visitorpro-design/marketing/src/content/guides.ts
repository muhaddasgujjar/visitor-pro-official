import type { Faq } from '~/lib/seo';

/** The day the texts last changed: the sitemap states it, so change it only with the texts. */
export const UPDATED = '2026-12-26';

export type Block = { h2: string; text?: string[]; steps?: [string, string][]; list?: string[]; table?: { caption: string; head: string[]; rows: string[][] } };
export type Guide = {
  path: string;
  /** Short, for links and the breadcrumb. */
  name: string;
  title: string;
  description: string;
  h1: string;
  /** The direct answer, first on the page. */
  answer: string;
  blocks: Block[];
  faqs: Faq[];
  related: string[];
};

export const HUB = '/visitor-management-software';

/**
 * Pages about one topic each. Every statement is checked against the product; do not add a feature,
 * customer, price or certificate that does not exist.
 */
export const topics: Guide[] = [
  {
    path: HUB,
    name: 'Visitor management software',
    title: 'Visitor Management Software for Gates and Reception | VisitorPro',
    description: 'What visitor management software does and how VisitorPro handles it: registration, QR passes, check-in, approvals, alerts, roll call, reports and an audit log.',
    h1: 'Visitor management software for gates and reception',
    answer: 'Visitor management software records who enters a building, why, whom they meet, and when they leave. VisitorPro does this with two connected tools: a mobile app for guards at the gate, and a web console for reception and administrators. Both show the same live list of who is on site.',
    blocks: [
      {
        h2: 'What it replaces',
        text: [
          'A paper register collects names, but it cannot be searched, it is easy to change, and it does not tell you who is still inside. VisitorPro keeps each visit as a record with a host, a purpose, an entry time, an exit time and the gate and guard for each.',
          'Visits that run past their pass are marked as an overstay, so an open visit is noticed the same day and not when somebody reads the book.',
        ],
      },
      {
        h2: 'How a visit runs from invite to exit',
        steps: [
          ['Invite or register', 'Staff pre-register a guest for a day and time, or register a walk-in with name, phone, host and purpose. An ID and a photo are asked for only if your settings say so.'],
          ['Check before the pass', 'Possible duplicates and watchlist matches are shown before a pass is issued.'],
          ['Send the pass', 'The visitor gets a QR pass by WhatsApp, SMS or email. They install nothing.'],
          ['Scan at the gate', 'The guard sees a clear result and checks the visitor in.'],
          ['Check out', 'The next scan checks the visitor out and closes the pass.'],
        ],
      },
      {
        h2: 'Who does what',
        table: {
          caption: 'What each role can do in VisitorPro',
          head: ['Role', 'Works in', 'Typical tasks'],
          rows: [
            ['Administrator', 'App and web console', 'Settings, team, watchlist, playbook, reports, audit log, ending a roll call'],
            ['Staff', 'App and web console', 'Registering and inviting visitors, deciding on requests, the front desk'],
            ['Guard', 'Mobile app', 'Scanning passes, check-in and check-out, checking returned equipment, starting a roll call'],
            ['Visitor', 'Nothing to install', 'Shows the QR pass or tells the guard the one-time code'],
          ],
        },
      },
      {
        h2: 'Reports, alerts and roll call',
        text: ['The console shows how many visitors are on site, expected and overdue, and updates while you watch. Administrators can compare today, the last 7 days or the last 30 days with the period before, save the report as a PDF, or have it emailed on a schedule.'],
        list: [
          'Alerts for overstays, watchlist matches and equipment that did not come back',
          'A roll call of everyone checked in, with each person marked safe or not yet',
          'An audit log of ID views, pass changes and administrator actions that nobody can edit',
          'Up to 200 guests invited at once from a spreadsheet file (CSV)',
        ],
      },
      {
        h2: 'What to check when you compare tools',
        list: [
          'Does the gate keep working when the internet is down, and what exactly works?',
          'Can a visitor use the pass without installing anything?',
          'Who can see a full ID number, and is each view recorded?',
          'How long are ID photos kept, and are they deleted automatically?',
          'Can you get your visitor list out as a file?',
        ],
        text: ['VisitorPro’s answers to these are in the questions below and on the pages about QR passes and the mobile app.'],
      },
    ],
    faqs: [
      { q: 'Is VisitorPro an app or a website?', a: 'Both. Guards use the mobile app at the gate. Reception and administrators can use the web console in a browser, and the two share the same records.' },
      { q: 'Can one account work with several organizations?', a: 'Yes. A person can belong to more than one organization, with a different role in each, and switch between them. Each organization’s records are kept apart.' },
      { q: 'How long are visitor records kept?', a: 'ID photos are deleted automatically after 30, 90, 180 or 365 days; the organization chooses. A visitor’s personal data can also be exported or erased by an administrator on request.' },
      { q: 'Can we have more than one gate?', a: 'Yes. An organization can add several gates or desks. Each pass belongs to one of them, and a scan at another gate shows “wrong site”.' },
    ],
    related: ['/qr-gate-pass', '/mobile-visitor-management', '/vehicle-equipment-passes'],
  },
  {
    path: '/qr-gate-pass',
    name: 'QR gate passes',
    title: 'QR Gate Pass System: How Digital Visitor Passes Work | VisitorPro',
    description: 'How a QR gate pass works: issuing, sending, scanning, what each scan result means, checking passes offline, and revoking a pass. Explained with VisitorPro.',
    h1: 'QR gate passes: how digital visitor passes work',
    answer: 'A QR gate pass is a digital visitor pass with a code that a guard scans at the entrance. In VisitorPro each pass belongs to one visit, one gate and a set time window. The scan tells the guard at once whether to let the visitor in, and records the entry.',
    blocks: [
      {
        h2: 'What is in a pass',
        list: [
          'A pass number the guard can type if the code cannot be read',
          'A QR code with a digital signature, so a made-up code is not accepted',
          'A time window: guests can arrive up to two hours early, and not after it ends',
          'The gate it is for, the host and the purpose of the visit',
          'A one-time code as a second way in',
        ],
      },
      {
        h2: 'What each scan result means',
        text: ['The guard does not have to interpret dates or lists. The app shows one result and the next step.'],
        table: {
          caption: 'Scan results in the VisitorPro app',
          head: ['Result', 'Meaning', 'What the guard does'],
          rows: [
            ['Valid', 'Right gate, right time', 'Checks the visitor in, or out if they are already inside'],
            ['Not yet valid', 'More than two hours early', 'Asks the visitor to wait or calls the host'],
            ['Expired', 'The time window is over', 'Asks the host for a new pass'],
            ['Wrong site', 'The pass is for another gate', 'Sends the visitor to the right gate'],
            ['Blocked', 'Revoked, or a watchlist match', 'Does not admit; a watchlist match also raises an alert'],
            ['Used', 'The visit is already closed', 'Registers a new visit if needed'],
          ],
        },
      },
      {
        h2: 'How passes are checked without internet',
        text: [
          'While the guard’s phone is online, the app keeps a list of current passes on the phone. The list holds fingerprints of the codes, not the codes themselves, and no ID numbers.',
          'If the network drops, a scan is compared with that list using the same rules: status, gate, time window and whether the visitor is already inside. Check-ins and check-outs wait in a queue and are sent when the phone is online again.',
          'There are two limits. A pass issued after the phone last updated is not on its list yet, and one-time codes can only be checked online. The pass number works offline.',
        ],
      },
      {
        h2: 'Changing or cancelling a pass',
        text: ['A pass can be sent again by another channel if the first message did not arrive. It can also be revoked with a reason. Phones that are online refuse it from then on, and phones that were offline do so after their next update. The change is written to the audit log.'],
      },
    ],
    faqs: [
      { q: 'Can a visitor share or copy the pass?', a: 'A screenshot would show the same code, so the pass is tied to one visit. Once a visitor is inside, the next scan is read as leaving, and after check-out the code is refused. Guards can also compare the visitor photo when your settings require one.' },
      { q: 'What if the visitor’s phone is dead?', a: 'The guard can find the visit by the pass number, or by the one-time code while online. Staff can also look the visitor up by name.' },
      { q: 'How is a QR pass sent?', a: 'By WhatsApp, SMS or email. WhatsApp and SMS messages open ready to send on the staff member’s own phone.' },
    ],
    related: ['/mobile-visitor-management', HUB, '/vehicle-equipment-passes'],
  },
  {
    path: '/mobile-visitor-management',
    name: 'Mobile visitor management',
    title: 'Mobile Visitor Management App for Guards | VisitorPro',
    description: 'What a guard can do from a phone with VisitorPro: scan passes, register walk-ins, work offline, check equipment and run an emergency roll call.',
    h1: 'Mobile visitor management for guards at the gate',
    answer: 'Mobile visitor management lets a guard run the gate from a phone instead of a desk computer and a paper register. With the VisitorPro app a guard can scan passes, register walk-ins, check vehicles and count people in an emergency, and most of it keeps working when the signal drops.',
    blocks: [
      {
        h2: 'What a guard does in the app',
        list: [
          'Scans a QR pass, or types the pass number or one-time code',
          'Registers a walk-in: name, phone, host, purpose, and an ID or photo if required',
          'Asks a host to approve someone who arrives without a pass',
          'Checks visitors out and sees who has stayed too long',
          'Records a vehicle’s driver, plate and items, and counts them again at the exit',
          'Starts a roll call and marks people as safe',
        ],
      },
      {
        h2: 'What works offline, and what does not',
        text: ['Gates often have the worst signal on the site, so this was planned from the start.'],
        table: {
          caption: 'VisitorPro app with and without a connection',
          head: ['Task', 'Without internet'],
          rows: [
            ['Scan a QR pass or type its number', 'Works, against the list saved on the phone'],
            ['Check in and check out', 'Works; sent when the phone is online again'],
            ['Register a walk-in', 'Works; waits in a queue on the phone'],
            ['Issue an equipment pass or do a return check', 'Works; waits in a queue on the phone'],
            ['Roll call', 'Works from the last saved list'],
            ['One-time codes', 'Need a connection'],
            ['Host approval by notification', 'Needs a connection'],
          ],
        },
      },
      {
        h2: 'Hosts approve from their phone',
        text: ['When someone arrives without a pass, the host gets a notification. Approving creates the visit and the pass. Declining asks for a reason. The guard sees the decision without calling around the building.'],
      },
      {
        h2: 'What stays on the phone',
        text: ['The app keeps a small encrypted copy of what the gate needs and removes the saved lists when the guard signs out. It does not ask for location, contacts or the microphone. The camera is used only when a guard scans a pass or takes a photo.'],
      },
      {
        h2: 'App for the gate, console for the office',
        text: ['The web console does the wider work: the live dashboard, invitations from a spreadsheet, the watchlist, team roles, reports and the audit log. Reception can also register a walk-in there, with photos from the computer’s camera. Both use the same records, so a check-in at the gate appears on the dashboard right away.'],
      },
    ],
    faqs: [
      { q: 'Is there an iPhone version?', a: 'Not yet. The Android app comes first, and the iPhone app is planned.' },
      { q: 'Does each guard need their own login?', a: 'Yes, so that every check-in shows who did it. An administrator adds guards by username, or guards join with a code and wait for approval.' },
      { q: 'Do we need special scanners?', a: 'No. The app uses the phone’s camera.' },
    ],
    related: ['/qr-gate-pass', '/vehicle-equipment-passes', HUB],
  },
  {
    path: '/vehicle-equipment-passes',
    name: 'Vehicle and equipment passes',
    title: 'Vehicle and Equipment Gate Pass Software | VisitorPro',
    description: 'Record drivers, number plates and every item at the gate, count them again at the exit, and see what did not come back. How VisitorPro equipment passes work.',
    h1: 'Vehicle and equipment gate passes',
    answer: 'A vehicle and equipment pass lists what a vehicle brings through the gate so the same items can be counted when it leaves. In VisitorPro the guard records the driver, plate and items at the entrance, does a return check at the exit, and any difference is shown and reported.',
    blocks: [
      {
        h2: 'What is recorded at the entrance',
        list: [
          'Driver’s name, phone and ID number; the ID number is encrypted and hidden in lists',
          'Number plate, vehicle type and how many people are in the vehicle',
          'The purpose, such as event setup, supplier delivery or maintenance',
          'Each item with its quantity',
          'Photos of the vehicle and the load, if your settings make them optional or required',
        ],
      },
      {
        h2: 'The return check at the exit',
        steps: [
          ['Count each item', 'The guard enters how many of each item are leaving. The app compares them with the entrance list.'],
          ['Check the vehicle', 'Three short vehicle checks are answered, and a return photo is taken if required.'],
          ['Close or explain', 'If everything matches, the pass is verified. If not, the guard has to write a note, and the pass is marked as an issue.'],
          ['Leave the rest open', 'When only part of the load comes back, the pass can stay open for the remaining items.'],
        ],
      },
      {
        h2: 'An example',
        table: {
          caption: 'Example of a return check with missing cables',
          head: ['Item', 'In', 'Out', 'Result'],
          rows: [
            ['Speakers', '4', '4', 'Matches'],
            ['Cables', '20', '18', '2 missing'],
            ['Stage lights', '6', '6', 'Matches'],
          ],
        },
        text: ['The two missing cables put the pass in the “issue” state with the guard’s note, and administrators get an alert.'],
      },
      {
        h2: 'Nothing is forgotten overnight',
        text: ['A pass that is still open at the end of the day raises one alert to the people who verify returns. If the pass is linked to a visit, the visitor cannot be checked out while it is open. Only an administrator can reopen a closed pass.'],
      },
    ],
    faqs: [
      { q: 'Can it be used for goods that go out and come back?', a: 'Yes. A pass is either for items brought in or for items taken out, and the same items are counted again on the way back.' },
      { q: 'Are photos required?', a: 'That is your choice. Entry and return photos can be off, optional or required for the whole organization.' },
      { q: 'Does it read number plates automatically?', a: 'No. The guard types the plate. VisitorPro does not use plate-recognition cameras.' },
    ],
    related: [`${HUB}/warehouses`, `${HUB}/hotels`, `${HUB}/factories`],
  },
];
