/** The seven steps of the mobile app tour and the sample data on its screens. */
export const tourSteps = [
  {
    label: 'Home',
    who: 'Everyone',
    title: 'Your day at a glance.',
    text: 'Open the app and see how many visitors are on site, what is waiting for you and the shortcuts you use most.',
    icon: 'M4 11l8-7 8 7v9H4z',
    points: [
      'A live on-site count against your site capacity',
      'Shortcuts to scan, register, pre-book and passes',
      'Requests waiting for approval, soonest first'
    ]
  },
  {
    label: 'Scan and check in',
    who: 'Guard · Staff',
    title: 'Scan a pass, get a clear answer.',
    text: 'Point the camera at the visitor’s QR pass. The result screen tells the guard what to do in under a second, and entry time, gate and guard are recorded.',
    icon: 'M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3M4 12h16',
    points: [
      'Valid, expired, wrong site or blocked, each with its own screen',
      'Camera unreadable? Type the one-time code instead',
      'Scans are verified on the phone and queue offline until the network returns'
    ]
  },
  {
    label: 'Register and pre-book',
    who: 'Guard · Staff · Host',
    title: 'Walk-ins in seconds, guests invited ahead.',
    text: 'Register a walk-in with name, phone, host and purpose, or pre-book a guest for a day and time. Duplicates and watchlist matches are caught before the pass is issued.',
    icon: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-3.9 3.1-7 7-7s7 3.1 7 7M19 8v6M16 11h6',
    points: [
      'ID number or ID image and a photo when your policy asks for them',
      'Privacy and NDA consent stored with a timestamp for each visit',
      'Invite goes out by WhatsApp, with SMS and email as fallbacks'
    ]
  },
  {
    label: 'Gate passes',
    who: 'Everyone',
    title: 'Every visit gets a pass you can trust.',
    text: 'Each pass has a number, a validity window and a QR code signed so it can’t be forged. Find any pass by status or search, and fix problems from its screen.',
    icon: 'M3 8a2 2 0 012-2h14a2 2 0 012 2v2a2 2 0 000 4v2a2 2 0 01-2 2H5a2 2 0 01-2-2v-2a2 2 0 000-4zM14 6v12',
    points: [
      'Filter by Active, Used, Expired or Revoked',
      'Resend a pass by another channel if the first one failed',
      'Revoke with a reason, and the revoke is written to the audit log'
    ]
  },
  {
    label: 'Requests and approvals',
    who: 'Host · Staff',
    title: 'Hosts approve from a notification.',
    text: 'When someone arrives without a pass, the host gets a push. One tap approves or declines, and the gate and the visitor are told straight away.',
    icon: 'M6 9a6 6 0 1112 0c0 6 2.5 7 2.5 7h-17S6 15 6 9zM10 20a2 2 0 004 0',
    points: [
      'Approving creates the visit and sends the pass to the visitor',
      'A decline needs a reason, which the visitor receives',
      'Waiting requests are listed soonest first on the Home screen'
    ]
  },
  {
    label: 'Vehicles and equipment',
    who: 'Guard · Staff',
    title: 'What went in must come out.',
    text: 'Event vendors, deliveries and contractors arrive with loads. Log the driver, plate and every item on entry, then count them again at exit.',
    icon: 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10',
    points: [
      'Verified when every count matches, Issue when something is missing',
      'Entry and return photos set to Off, Optional or Required per organization',
      'A visit with an open equipment pass can’t be checked out'
    ]
  },
  {
    label: 'Alerts and emergency',
    who: 'Admin · Guard',
    title: 'Know who is inside when it matters.',
    text: 'Overstays, watchlist matches and equipment mismatches raise an alert. In an emergency, start a roll call and see everyone on site with Safe or Not yet.',
    icon: 'M12 3l9 16H3zM12 10v4M12 17.5v.01',
    points: [
      'Overstay alerts reach the host and the guard',
      'Watchlist matches warn the guard; an override needs a logged note',
      'Roll call works from the last synced list and can be exported'
    ]
  }
];

export const homeTiles = [
  { label: 'Scan in', bg: 'var(--tint)' },
  { label: 'Register', bg: 'var(--ok-bg)' },
  { label: 'Pre-book', bg: 'var(--warn-bg)' },
  { label: 'Passes', bg: 'var(--bad-bg)' }
];

export const homeRecent = [
  { ini: 'HF', name: 'Hira Farooq', sub: 'Left 1:48 PM', bg: '#FFE3D0', tag: 'Left', tagBg: 'var(--tint2)', tagFg: 'var(--body)' },
  { ini: 'BA', name: 'Bilal Ahmed', sub: 'In 1:10 PM', bg: 'var(--ok-bg)', tag: 'On site', tagBg: 'var(--ok-bg)', tagFg: 'var(--ok)' }
];

export const scanStates = [
  { label: 'Valid', note: 'Check in', dot: '#5EE6A8' },
  { label: 'Expired', note: 'Ask host', dot: '#F5B54A' },
  { label: 'Wrong site', note: 'Redirect', dot: '#8FB0FF' },
  { label: 'Blocked', note: 'Alert guard', dot: '#FF8A80' }
];

export const registerRows = [
  { k: 'Name', v: 'Rina Sari' },
  { k: 'Host', v: 'Sara Qureshi' },
  { k: 'Purpose', v: 'Client meeting' },
  { k: 'When', v: 'Today 2:00 PM' },
  { k: 'ID', v: 'Scan or type' }
];

export const requests = [ { name: 'Mehwish Ali', sub: 'Interview candidate · for Maryam Noor' }, { name: 'Bilal Ahmed', sub: 'Board guest · for Sara Qureshi' } ];

export const equipmentItems = [
  { name: 'Speakers', out: 4, back: 4, bg: 'var(--ok-bg)', fg: 'var(--ok)' },
  { name: 'Cables', out: 20, back: 18, bg: 'var(--bad-bg)', fg: 'var(--bad)' },
  { name: 'Stage lights', out: 6, back: 6, bg: 'var(--ok-bg)', fg: 'var(--ok)' }
];

export const rollCallNames = [ 'Rina Sari', 'Hira Farooq', 'Usman Tariq', 'Mehwish Ali', 'Bilal Ahmed' ];

export const appExtras = [ 'Organization switcher', 'Watchlist screening', 'Offline queue and sync', 'Team and join codes', 'Reports and PDF export', 'Audit log' ];
