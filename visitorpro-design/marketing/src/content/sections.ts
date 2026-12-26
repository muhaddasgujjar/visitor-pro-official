export const recordNumbers = [
  {
    big: '30 s',
    val: 30,
    suffix: ' s',
    title: 'Check-in target',
    text: 'Designed so a guard can register a walk-in and issue a pass in under half a minute.'
  },
  {
    big: '9',
    val: 9,
    suffix: '',
    title: 'Organization types',
    text: 'Office, hotel, hospital, school, university, factory, warehouse, residential and events.'
  },
  {
    big: '3',
    val: 3,
    suffix: '',
    title: 'Roles, each with its own permissions',
    text: 'Admin, staff and guard see and do only what their job needs.'
  },
  { big: '11', val: 11, suffix: '', title: 'Web console modules', text: 'From the live dashboard to the audit log, all in a browser.' }
];

export const paperProblems = [
  'Handwriting is slow and hard to read',
  'Nobody can search last month’s visitors',
  'Entries are easy to change or falsify',
  'In an emergency, no one knows who is inside'
];

export const proAnswers = [
  'Pass, photo and consent captured on a phone',
  'Search by name, company or pass number',
  'Append-only audit log of every ID view and change',
  'One-tap roll call of everyone on site'
];

export const roles = [
  {
    name: 'Admin',
    bg: 'var(--vio-bg)',
    fg: 'var(--vio)',
    where: 'App + web console',
    who: 'Owner or facility manager',
    points: [ 'Sets policies, retention and the playbook', 'Manages the team and reads the audit log', 'Starts and ends emergency roll call' ]
  },
  {
    name: 'Staff',
    bg: 'var(--tint)',
    fg: 'var(--acc-d)',
    where: 'App + web console',
    who: 'Reception, hosts, HR desk',
    points: [ 'Registers and pre-books visitors', 'Approves or declines requests', 'Runs the front desk screen' ]
  },
  {
    name: 'Guard',
    bg: 'var(--ok-bg)',
    fg: 'var(--ok)',
    where: 'Mobile app',
    who: 'Gate personnel',
    points: [ 'Scans passes and checks people in and out', 'Verifies vehicle and equipment returns', 'Raises alerts and starts roll call' ]
  },
  {
    name: 'Visitor',
    bg: 'var(--warn-bg)',
    fg: 'var(--warn)',
    where: 'No app needed',
    who: 'Guest, driver or vendor',
    points: [ 'Gets a QR pass and one-time code', 'Arrives by WhatsApp, SMS or email', 'Can ask for personal data to be deleted' ]
  }
];

export const securityPoints = [
  {
    n: '01',
    title: 'Every organization is walled off',
    text: 'Each record carries an organization ID and the database itself refuses rows from any other organization.'
  },
  {
    n: '02',
    title: 'IDs stay masked',
    text: 'ID numbers are encrypted with a per-organization key and masked in every list. Viewing one needs an explicit reveal that is logged.'
  },
  {
    n: '03',
    title: 'Photos behind short-lived links',
    text: 'Images sit in a private encrypted store and are served through links that expire after 60 seconds.'
  },
  {
    n: '04',
    title: 'Passes that can’t be forged',
    text: 'Each QR carries a signed token tied to the pass, the site and its time window, checked on the phone even offline.'
  },
  {
    n: '05',
    title: 'An audit trail nobody can edit',
    text: 'ID views, pass changes and admin actions go into an append-only log with the actor, action, target and time.'
  },
  {
    n: '06',
    title: 'Retention and data rights',
    text: 'Choose how long ID images are kept. A nightly job removes the old ones, and a visitor’s personal data can be deleted on request.'
  }
];
