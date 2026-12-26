/** Sample data for the web console preview, and its eleven modules. */
export const dashStats = [
  { label: 'On site', value: '12', color: '#2456E8' },
  { label: 'Expected', value: '8', color: '#0F1B3D' },
  { label: 'Left today', value: '18', color: '#0F1B3D' },
  { label: 'Overstay', value: '1', color: 'var(--bad)' }
];

export const repStats = [
  { label: 'Total visitors', value: '30' },
  { label: 'Checked in', value: '12' },
  { label: 'Checked out', value: '18' },
  { label: 'Pending', value: '5' }
];

export const logRows = [
  { name: 'Rina Sari', sub: 'Client meeting', bg: 'var(--ok-bg)', fg: 'var(--ok)', tag: 'On site' },
  { name: 'Hira Farooq', sub: 'Courier drop-off', bg: 'var(--tint2)', fg: 'var(--body)', tag: 'Left' },
  { name: 'Usman Tariq', sub: 'IT contractor', bg: 'var(--bad-bg)', fg: 'var(--bad)', tag: 'Overstay' },
  { name: 'Mehwish Ali', sub: 'Interview candidate', bg: 'var(--tint)', fg: 'var(--acc-d)', tag: 'Expected' }
];

export const tableRows = [
  {
    name: 'Rina Sari',
    sub: 'Client meeting',
    host: 'Sara Qureshi',
    id: '·····-·······-4821',
    bg: 'var(--ok-bg)',
    fg: 'var(--ok)',
    tag: 'On site'
  },
  {
    name: 'Hira Farooq',
    sub: 'Courier drop-off',
    host: 'Hamza Ali',
    id: '·····-·······-1190',
    bg: 'var(--tint2)',
    fg: 'var(--body)',
    tag: 'Left'
  },
  {
    name: 'Usman Tariq',
    sub: 'IT contractor',
    host: 'Maryam Noor',
    id: '·····-·······-7302',
    bg: 'var(--bad-bg)',
    fg: 'var(--bad)',
    tag: 'Overstay'
  },
  {
    name: 'Mehwish Ali',
    sub: 'Interview candidate',
    host: 'Maryam Noor',
    id: 'Pre-booked',
    bg: 'var(--tint)',
    fg: 'var(--acc-d)',
    tag: 'Expected'
  },
  {
    name: 'Bilal Ahmed',
    sub: 'Board guest',
    host: 'Sara Qureshi',
    id: '·····-·······-5516',
    bg: 'var(--ok-bg)',
    fg: 'var(--ok)',
    tag: 'On site'
  }
];

export const deskRows = [
  { name: 'Rina S.', sub: 'Host: Sara Q. · 2:00 PM', btn: 'Check in', bg: '#2456E8', fg: '#fff' },
  { name: 'Mehwish A.', sub: 'Host: Maryam N. · 3:30 PM', btn: 'Check in', bg: '#2456E8', fg: '#fff' },
  { name: 'Bilal A.', sub: 'On site since 1:10 PM', btn: 'Check out', bg: 'var(--tint)', fg: 'var(--acc-d)' },
  { name: 'Usman T.', sub: 'Pass expired 4:00 PM', btn: 'Check out', bg: 'var(--bad-bg)', fg: 'var(--bad)' }
];

export const hourBars = [
  { label: '8a', h: 44, color: 'var(--hov)', delay: '0s' },
  { label: '10a', h: 78, color: 'var(--hov)', delay: '0.07s' },
  { label: '12p', h: 120, color: '#2456E8', delay: '0.14s' },
  { label: '2p', h: 96, color: 'var(--hov)', delay: '0.21000000000000002s' },
  { label: '4p', h: 70, color: 'var(--hov)', delay: '0.28s' },
  { label: '6p', h: 36, color: 'var(--hov)', delay: '0.35000000000000003s' }
];

export const trafficBars = [
  { label: 'Mon', h: 92, color: 'var(--hov)', delay: '0s' },
  { label: 'Tue', h: 110, color: 'var(--hov)', delay: '0.07s' },
  { label: 'Wed', h: 126, color: 'var(--hov)', delay: '0.14s' },
  { label: 'Thu', h: 118, color: 'var(--hov)', delay: '0.21000000000000002s' },
  { label: 'Fri', h: 140, color: '#2456E8', delay: '0.28s' },
  { label: 'Sat', h: 54, color: 'var(--hov)', delay: '0.35000000000000003s' },
  { label: 'Sun', h: 38, color: 'var(--hov)', delay: '0.42000000000000004s' }
];

export const filters = [ 'All 12', 'On site 5', 'Expected 3', 'Left 3', 'Overstay 1' ];

export const officeModules = [
  {
    c: 0,
    r: 0,
    i: 0,
    n: '01',
    bg: 'var(--tint)',
    fg: 'var(--acc-d)',
    title: 'Dashboard',
    text: 'Live on-site, expected and left counts, the visitor log and visitors by hour.'
  },
  {
    c: 1,
    r: 0,
    i: 1,
    n: '02',
    bg: 'var(--ok-bg)',
    fg: 'var(--ok)',
    title: 'Visitors',
    text: 'Search and filter every visit, open a detail drawer, reveal an ID with an audit entry, export CSV.'
  },
  {
    c: 0,
    r: 1,
    i: 2,
    n: '03',
    bg: 'var(--warn-bg)',
    fg: 'var(--warn)',
    title: 'Pre-registrations',
    text: 'Invite one guest or hundreds at once from a CSV file.'
  },
  {
    c: 1,
    r: 1,
    i: 3,
    n: '04',
    bg: 'var(--vio-bg)',
    fg: 'var(--vio)',
    title: 'Equipment passes',
    text: 'Vehicle and item passes with return verification and photos.'
  },
  {
    c: 0,
    r: 2,
    i: 4,
    n: '05',
    bg: 'var(--tint)',
    fg: 'var(--acc-d)',
    title: 'Team',
    text: 'Add members by username, set roles and sites, switch access off.'
  },
  {
    c: 1,
    r: 2,
    i: 5,
    n: '06',
    bg: 'var(--bad-bg)',
    fg: 'var(--bad)',
    title: 'Watchlist',
    text: 'Flag people by name or ID number, with a reason, screened at every check-in.'
  }
];

export const controlModules = [
  {
    c: 0,
    r: 0,
    i: 6,
    n: '07',
    bg: 'var(--ok-bg)',
    fg: 'var(--ok)',
    title: 'Reports',
    text: 'Daily, weekly and monthly totals with charts, PDF export and scheduled report emails.'
  },
  {
    c: 1,
    r: 0,
    i: 7,
    n: '08',
    bg: 'var(--warn-bg)',
    fg: 'var(--warn)',
    title: 'Audit log',
    text: 'Search who viewed, changed or issued what. Entries can’t be edited. Export CSV.'
  },
  {
    c: 0,
    r: 1,
    i: 8,
    n: '09',
    bg: 'var(--vio-bg)',
    fg: 'var(--vio)',
    title: 'Playbook',
    text: 'Edit your own visit purposes, house rules, questions and checklists, or reset to defaults.'
  },
  {
    c: 1,
    r: 1,
    i: 9,
    n: '10',
    bg: 'var(--tint)',
    fg: 'var(--acc-d)',
    title: 'Settings',
    text: 'ID, photo, consent and host-approval policies, ID retention, capacity and end of day.'
  },
  {
    c: 0,
    r: 2,
    i: 10,
    n: '11',
    bg: 'var(--ok-bg)',
    fg: 'var(--ok)',
    title: 'Front desk',
    text: 'A full-screen lobby display for arrivals and one-tap check-in and check-out.'
  }
];
