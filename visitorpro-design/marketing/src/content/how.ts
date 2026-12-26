export const howSteps = [
  {
    title: 'Invite or register',
    text: 'Pre-book a guest by WhatsApp, SMS or email, or register a walk-in: name, phone, host, purpose, plus ID and photo where your policy asks.'
  },
  {
    title: 'The visitor gets a QR pass',
    text: 'A QR pass and a one-time code reach the visitor’s phone. No app to install, no account to create.'
  },
  {
    title: 'The guard scans at the gate',
    text: 'One scan gives a clear result: valid, expired, wrong site or blocked. If the camera can’t read it, type the code.'
  },
  {
    title: 'Track it, then check out',
    text: 'See who is on site, who has left and who has overstayed. Check out in one tap and the pass closes.'
  }
];

export const sampleVisitors = [
  { ini: 'RS', name: 'Rina Sari', sub: 'In 2:04 PM', bg: 'var(--vio-bg)', tag: 'On site', tagBg: 'var(--ok-bg)', tagFg: 'var(--ok)' },
  { ini: 'HF', name: 'Hira Farooq', sub: 'Out 1:48 PM', bg: '#FFE3D0', tag: 'Left', tagBg: 'var(--tint2)', tagFg: 'var(--body)' },
  {
    ini: 'UT',
    name: 'Usman Tariq',
    sub: 'Pass expired 4:00 PM',
    bg: '#D7F0FF',
    tag: 'Overstay',
    tagBg: 'var(--bad-bg)',
    tagFg: 'var(--bad)'
  },
  { ini: 'BA', name: 'Bilal Ahmed', sub: 'In 1:10 PM', bg: 'var(--ok-bg)', tag: 'On site', tagBg: 'var(--ok-bg)', tagFg: 'var(--ok)' }
];
