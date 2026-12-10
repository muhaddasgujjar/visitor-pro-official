/**
 * In-memory database for the mock server. Seed data follows the design canvas
 * (Crescent Tech Park, Sara Qureshi, Hamza Ali, Imran Shah, Rina Sari ...).
 * All names, numbers and plates are fictional.
 */
import type * as S from '@/api/schema';
import type { Action, Role } from '@/lib/permissions';
import { maskIdNumber } from '@/lib/validation';

import { encryptId, hashId } from './crypto';

export const MOCK_PASSWORD = 'visitorpro';

export type DbUser = S.User & { password: string; failedLogins: number; lockedUntil: number | null; /** The Google account connected (sign in with Google). */ googleEmail?: string };
export type DbMembership = { userId: string; orgId: string; role: Role; siteId: string | null; active: boolean };
/** inSyncedAt / outSyncedAt: when an action queued offline reached the server (its local time is inAt / outAt). */
export type DbVisit = S.Visit & {
  idNumberFull: string | null;
  /** Milestone 8: the consent text version accepted, kept with consentAt; not returned by the API. */
  consentVersion?: string | null;
  photoKey: string | null;
  idImageKey: string | null;
  inSyncedAt?: string | null;
  /** Site (gate) of the check-in and check-out, when recorded. */
  inGate?: string | null;
  outGate?: string | null;
  outSyncedAt?: string | null;
  /** Set once the overstay alert was raised, so it is raised only once. */
  overstayAlertedAt?: string | null;
  /** The visitor's email from a pre-booking, for an invite resent by email. Never returned. */
  email?: string | null;
};
export type DbWatch = Omit<S.WatchlistEntry, 'createdByName'> & { orgId: string; idNumberFull: string | null };
export type DbRequest = Omit<S.VisitorRequest, 'decidedByName'> & {
  orgId: string;
  /** The visitor's phone, for the approval or decline message. Not returned by the API. */
  phone: string;
  hostId: string | null;
  siteId: string;
  decidedBy: string | null;
};
/** Read state is per member; `audience` limits an alert to members whose role allows that action. */
export type DbAlert = Omit<S.Alert, 'readAt'> & { orgId: string; readBy: Record<string, string>; audience: Action | null };
export type DbAudit = S.AuditEntry & { orgId: string };
export type DbMark = { safe: boolean; byName: string; at: string };
export type DbEmergency = {
  id: string;
  orgId: string;
  startedAt: string;
  startedByName: string;
  endedAt: string | null;
  endedByName: string | null;
  /** visit id -> the latest mark */
  safe: Record<string, DbMark>;
};
/** A push sent by the mock: kept for tests, and handed to the device transport (see push.ts). */
export type DbPush = { userId: string; token: string; title: string; body: string; data: S.PushData; at: string };
/** A WhatsApp, SMS or email message to a visitor. */
export type DbMessage = { to: string; channel: S.InviteChannel; text: string; at: string };
/**
 * The driver's CNIC is stored encrypted with a hash for matching (PRD section 9); the API returns only
 * the masked form. createdById: staff may reveal IDs only on passes they issued.
 */
export type DbEquipment = S.EquipmentPass & {
  driverIdCipher: string;
  driverIdHash: string;
  createdById: string;
  /** The mismatch alert is raised once per pass. */
  mismatchAlertedAt: string | null;
};
export type DbPass = S.Pass & {
  /** Single use: it finds the pass only until the check-in uses it (PRD section 9). */
  oneTimeCode: string;
  /** How the invite reached the visitor; null for walk-ins. */
  deliveredVia?: S.InviteChannel | null;
  /** Milestone 7: why and by whom the pass was revoked. */
  revokedReason?: string | null;
  revokedBy?: string | null;
};

export type Db = {
  users: DbUser[];
  orgs: S.Organization[];
  memberships: DbMembership[];
  joinRequests: S.JoinRequest[];
  visits: DbVisit[];
  passes: DbPass[];
  requests: DbRequest[];
  equipment: DbEquipment[];
  watchlist: DbWatch[];
  alerts: DbAlert[];
  audit: DbAudit[];
  emergencies: DbEmergency[];
  devices: { userId: string; token: string; platform: S.DevicePlatform }[];
  pushes: DbPush[];
  messages: DbMessage[];
  settings: Record<string, S.Settings>;
  /** W4: org id -> its saved report schedules (a range never saved is off). */
  reportSchedules: Record<string, S.ReportSchedule[]>;
  /** W5: org id -> its own edit of its type's playbook, kept for the type it was made on. */
  playbooks: Record<string, { baseType: string; edit: S.UpdatePlaybookInput; updatedAt: string; updatedByName: string }>;
  /** access token -> user id */
  accessTokens: Map<string, string>;
  /** refresh token -> user id (rotated on every refresh) */
  refreshTokens: Map<string, string>;
  /** revoked refresh token -> why, so the app can tell a disabled member apart from an expired session */
  revokedRefreshTokens: Map<string, S.ErrorCode>;
  /** Milestone 8: password reset token -> who and until when; deleted once used. */
  resetTokens: Map<string, { userId: string; expiresAt: number }>;
  /** Milestone 8: email -> times a reset link was asked for, for the rate limit. */
  resetRequests: Map<string, number[]>;
  /** `${userId}:${key}` -> stored response, for idempotent replays */
  idempotency: Map<string, { status: number; body: unknown }>;
  seq: number;
};

/** Today at hh:mm, as ISO. */
function today(hhmm: string, base: Date): string {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(base);
  d.setHours(h ?? 0, m ?? 0, 0, 0);
  return d.toISOString();
}

function addHours(iso: string, hours: number): string {
  return new Date(new Date(iso).getTime() + hours * 3_600_000).toISOString();
}

export function createSeedDb(now: Date = new Date()): Db {
  const org1: S.Organization = {
    id: 'org_crescent',
    name: 'Crescent Tech Park',
    code: 'CTP-4821',
    type: 'office',
    size: '51-200',
    photoPolicy: 'optional',
    retentionDays: 90,
    sites: [
      { id: 'site_main', orgId: 'org_crescent', name: 'Main Gate' },
      { id: 'site_gate2', orgId: 'org_crescent', name: 'Gate 2' },
    ],
  };
  const org2: S.Organization = {
    id: 'org_lakeview',
    name: 'Lakeview Hotel',
    code: 'LVH-1180',
    type: 'hotel',
    size: '11-50',
    photoPolicy: 'required',
    retentionDays: 30,
    sites: [{ id: 'site_back', orgId: 'org_lakeview', name: 'Back Gate' }],
  };

  const user = (id: string, username: string, name: string): DbUser => ({
    id,
    username,
    name,
    email: `${username.replace('.', '')}@example.com`,
    phone: '+92 300 1234567',
    avatarUrl: null,
    title: null,
    avatarPreset: null,
    password: MOCK_PASSWORD,
    failedLogins: 0,
    lockedUntil: null,
  });

  const users = [
    user('u_sara', 'sara.qureshi', 'Sara Qureshi'),
    user('u_hamza', 'hamza.ali', 'Hamza Ali'),
    user('u_maryam', 'maryam.noor', 'Maryam Noor'),
    user('u_imran', 'imran.shah', 'Imran Shah'),
    user('u_kamran', 'kamran.butt', 'Kamran Butt'),
    user('u_zoya', 'zoya.rehman', 'Zoya Rehman'),
    user('u_ali', 'ali.raza', 'Ali Raza'),
  ];

  const memberships: DbMembership[] = [
    { userId: 'u_sara', orgId: org1.id, role: 'admin', siteId: null, active: true },
    { userId: 'u_hamza', orgId: org1.id, role: 'staff', siteId: 'site_main', active: true },
    { userId: 'u_maryam', orgId: org1.id, role: 'staff', siteId: 'site_main', active: true },
    { userId: 'u_imran', orgId: org1.id, role: 'guard', siteId: 'site_main', active: true },
    { userId: 'u_kamran', orgId: org1.id, role: 'guard', siteId: 'site_gate2', active: true },
    { userId: 'u_zoya', orgId: org1.id, role: 'staff', siteId: 'site_main', active: false },
    // One person, several organizations, a different role in each (PRD section 2).
    { userId: 'u_sara', orgId: org2.id, role: 'staff', siteId: 'site_back', active: true },
    { userId: 'u_imran', orgId: org2.id, role: 'admin', siteId: null, active: true },
  ];

  const maryam = { id: 'u_maryam', name: 'Maryam Noor' };
  const history: [string, string][] = [
    ['Adeel Shah', 'Metro Prints'], ['Bushra Khan', 'Sky Telecom'], ['Danish Ali', 'Nova Logistics'], ['Erum Javed', 'Zenith Audit'],
    ['Faisal Noor', 'Apex Couriers'], ['Ghazala Pervez', 'Pine Labs'], ['Haris Butt', 'Blue Ridge Supply'], ['Iqra Saleem', 'Orbit Interiors'],
    ['Junaid Akhtar', 'Crescent Foods'], ['Kiran Abbas', 'Maju Jaya Ltd'], ['Laiba Riaz', 'Metro Prints'], ['Mohsin Raza', 'Sky Telecom'],
    ['Nimra Aslam', 'Nova Logistics'], ['Omer Farooq', 'Zenith Audit'], ['Parveen Akram', 'Apex Couriers'], ['Qasim Ali', 'Pine Labs'],
    ['Rabia Anwar', 'Blue Ridge Supply'], ['Saad Hassan', 'Orbit Interiors'], ['Tahira Bibi', 'Crescent Foods'], ['Umair Khalid', 'Maju Jaya Ltd'],
    ['Waqas Ahmed', 'Metro Prints'], ['Yasmin Shah', 'Sky Telecom'],
  ];

  const visit = (
    id: string,
    name: string,
    company: string,
    purpose: string,
    status: S.VisitStatus,
    time: string,
    idNumber: string,
    passNumber: string,
    phone: string,
    host: { id: string; name: string } = { id: 'u_hamza', name: 'Hamza Ali' },
  ): DbVisit => ({
    id,
    orgId: org1.id,
    visitor: {
      id: `vr_${id}`,
      name,
      phone,
      company,
      idType: 'cnic',
      idNumberMasked: maskIdNumber(idNumber),
    },
    idNumberFull: idNumber,
    photoKey: null,
    idImageKey: `id/${id}.jpg`,
    registeredById: host.id,
    hostId: host.id,
    hostName: host.name,
    siteId: 'site_main',
    purpose,
    scenario: null,
    status,
    expectedAt: status === 'expected' ? today(time, now) : today('07:50', now),
    inAt: status === 'expected' ? null : today(time, now),
    outAt: status === 'left' ? today('09:55', now) : null,
    consentAt: status === 'expected' ? null : today(time, now),
    passNumber,
  });

  const visits: DbVisit[] = [
    visit('v_rina', 'Rina Sari', 'Maju Jaya Ltd', 'Business meeting', 'on_site', '08:24', '35202-1234482-1', 'VP-0471', '+92 300 1110001'),
    visit('v_bilal', 'Bilal Ahmed', 'Nova Logistics', 'Delivery', 'overstay', '06:50', '42101-7654321-3', 'VP-0468', '+92 300 1110002', maryam),
    visit('v_sana', 'Sana Malik', 'Orbit Interiors', 'Interview', 'expected', '11:30', '61101-2345678-5', 'VP-0472', '+92 300 1110003'),
    visit('v_usman', 'Usman Tariq', 'Blue Ridge Supply', 'Maintenance', 'on_site', '07:32', '35201-8765432-7', 'VP-0469', '+92 300 1110004'),
    visit('v_hira', 'Hira Farooq', 'Crescent Foods', 'Meeting', 'left', '07:20', '37405-1122334-9', 'VP-0466', '+92 300 1110005'),
    // Earlier visits, so the list has more than one page (fictional people).
    ...history.map(([name, company], i) => {
      const v = visit(`v_h${i + 1}`, name, company, i % 2 ? 'Delivery' : 'Meeting', 'left', '10:00', `3520${i % 10}-${String(1000000 + i * 7919).slice(0, 7)}-${i % 10}`, `VP-03${String(i).padStart(2, '0')}`, `+92 301 22200${String(i).padStart(2, '0')}`);
      const day = addHours(today('10:00', now), -24 * (1 + Math.floor(i / 4)));
      return { ...v, expectedAt: day, inAt: day, outAt: addHours(day, 1 + (i % 3)), consentAt: day };
    }),
  ];

  // Bilal's overstay alert is already raised (al_1): the sweep must not raise it again.
  visits.find((v) => v.id === 'v_bilal')!.overstayAlertedAt = addHours(now.toISOString(), -1);

  const passes: DbPass[] = visits.map((v, i) => {
    const expired = v.status === 'overstay';
    return {
      id: `p_${v.id}`,
      orgId: org1.id,
      visitId: v.id,
      number: v.passNumber ?? `VP-${i}`,
      qrToken: `qr.${v.id}.signed`,
      siteId: v.siteId,
      // Windows are relative to the seed time so scan results do not depend on the time of day.
      validFrom: addHours(now.toISOString(), -3),
      validTo: expired ? addHours(now.toISOString(), -1) : addHours(now.toISOString(), 8),
      status: v.status === 'expected' ? 'active' : expired ? 'expired' : 'used',
      oneTimeCode: String(482100 + i),
    };
  });

  // Requests made from the visitor link (fictional people); times are later today so they stay ahead.
  const requests: DbRequest[] = [
    ['rq_farhan', 'Farhan Qadir', 'Zenith Audit', 'Audit meeting', 'Maryam Noor', 'u_maryam', 5, '+92 300 4440001'],
    ['rq_nadia', 'Nadia Iqbal', 'Pine Labs', 'Product demo', 'Hamza Ali', 'u_hamza', 3, '+92 300 4440002'],
    ['rq_tariq', 'Tariq Mehmood', 'Apex Couriers', 'Delivery', 'Store office', null, 4, '+92 300 4440003'],
  ].map(([id, visitorName, company, purpose, hostName, hostId, inHours, phone], i) => ({
    id: id as string,
    orgId: org1.id,
    visitId: null,
    visitorName: visitorName as string,
    company: company as string,
    purpose: purpose as string,
    hostName: hostName as string,
    hostId: hostId as string | null,
    siteId: 'site_main',
    phone: phone as string,
    expectedAt: addHours(now.toISOString(), inHours as number),
    requestedAt: addHours(now.toISOString(), -1 - i),
    status: 'pending' as const,
    decidedBy: null,
    decidedAt: null,
    reason: null,
    passNumber: null,
  }));

  const watchlist: DbWatch[] = [
    { id: 'w_kashif', orgId: org1.id, name: 'Kashif M.', idNumberMasked: null, idNumberFull: null, reasonCode: 'banned', note: null, reason: 'Banned by management', createdBy: 'u_sara', createdAt: addHours(now.toISOString(), -24 * 30) },
    { id: 'w_5521', orgId: org1.id, name: null, idNumberMasked: maskIdNumber('35202-9988552-1'), idNumberFull: '35202-9988552-1', reasonCode: 'failed_id', note: null, reason: 'Failed ID check', createdBy: 'u_sara', createdAt: addHours(now.toISOString(), -24 * 100) },
  ];

  const equipment: DbEquipment[] = [
    seedEquipment(org1.id, {
      id: 'eq_1',
      // Came with Usman Tariq's maintenance visit: his check-out waits for this pass.
      visitId: 'v_usman',
      visitName: 'Usman Tariq',
      number: 'EQ-1042',
      driverName: 'Asif Khan',
      cnic: '35202-5566778-1',
      phone: '+92 321 5550101',
      plate: 'LHR-6620',
      vehicleType: 'Truck',
      people: 3,
      helper: 'Naveed',
      purpose: 'Event setup',
      scenario: 'ev_office',
      direction: 'in',
      status: 'out_on_site',
      items: [
        { id: 'it_1', name: 'Speakers', qtyExpected: 4, qtyReturned: null },
        { id: 'it_2', name: 'Cables', qtyExpected: 20, qtyReturned: null },
      ],
      createdAt: addHours(now.toISOString(), -2),
      createdById: 'u_imran',
      createdByName: 'Imran Shah',
    }),
    seedEquipment(org1.id, {
      id: 'eq_2',
      visitId: null,
      visitName: null,
      number: 'EQ-1039',
      driverName: 'Rashid Mehmood',
      cnic: '42101-3344556-7',
      phone: '+92 333 5550202',
      plate: 'LEA-5521',
      vehicleType: 'Van',
      people: 2,
      helper: null,
      purpose: 'Vendor delivery',
      scenario: null,
      direction: 'in',
      status: 'verified',
      items: [{ id: 'it_3', name: 'Water dispensers', qtyExpected: 6, qtyReturned: 6 }],
      createdAt: addHours(now.toISOString(), -26),
      createdById: 'u_imran',
      createdByName: 'Imran Shah',
      closedAt: addHours(now.toISOString(), -23),
    }),
    seedEquipment(org1.id, {
      id: 'eq_3',
      visitId: null,
      visitName: null,
      number: 'EQ-1040',
      driverName: 'Zeeshan Ali',
      cnic: '61101-2233445-9',
      phone: '+92 300 5550303',
      plate: 'ICT-2210',
      vehicleType: 'Pickup',
      people: 2,
      helper: 'Bilawal',
      purpose: 'Maintenance',
      scenario: null,
      direction: 'out',
      status: 'issue',
      items: [
        { id: 'it_4', name: 'Projector', qtyExpected: 1, qtyReturned: 1 },
        { id: 'it_5', name: 'Extension cords', qtyExpected: 5, qtyReturned: 3 },
      ],
      createdAt: addHours(now.toISOString(), -30),
      createdById: 'u_hamza',
      createdByName: 'Hamza Ali',
      closedAt: addHours(now.toISOString(), -25),
      note: '2 extension cords left at the hall',
      mismatchAlertedAt: addHours(now.toISOString(), -25),
    }),
  ];

  const alerts: DbAlert[] = [
    { id: 'al_1', orgId: org1.id, type: 'overstay', targetId: 'v_bilal', target: { type: 'visit', id: 'v_bilal' }, title: 'Bilal Ahmed overstayed', body: 'The pass expired and the visitor is still on site.', at: addHours(now.toISOString(), -1), readBy: {}, audience: null },
    { id: 'al_2', orgId: org1.id, type: 'request', targetId: 'rq_farhan', target: { type: 'requests', id: null }, title: '3 visitor requests', body: 'Waiting for approval.', at: addHours(now.toISOString(), -2), readBy: {}, audience: 'request.decide' },
  ];

  const audit: DbAudit[] = [
    { id: 'a_1', orgId: org1.id, actorId: 'u_imran', actorName: 'Imran Shah', action: 'id.view', type: 'id_access', targetType: 'visit', targetId: 'v_bilal', summary: 'Imran viewed the ID of Bilal Ahmed', at: today('10:05', now) },
    { id: 'a_2', orgId: org1.id, actorId: 'u_sara', actorName: 'Sara Qureshi', action: 'settings.retention', type: 'admin', targetType: 'org', targetId: org1.id, summary: 'Sara set ID image retention to 90 days', at: today('09:12', now) },
    { id: 'a_3', orgId: org1.id, actorId: 'u_hamza', actorName: 'Hamza Ali', action: 'pass.issue', type: 'passes', targetType: 'pass', targetId: 'p_v_rina', summary: 'Hamza issued pass VP-0471 to Rina Sari', at: today('08:24', now) },
  ];

  const settingsFor = (org: S.Organization): S.Settings => ({
    requireIdScan: true,
    requirePhoto: true,
    hostApproval: true,
    consent: true,
    overstayAlerts: true,
    watchlistScreening: true,
    retentionDays: org.retentionDays,
    photoPolicy: org.photoPolicy,
    capacity: 40,
    // Four hours from now, so a fresh seed never starts with an end-of-day flag (tests set it as needed).
    endOfDay: hhmm(addHours(now.toISOString(), 4)),
  });

  return {
    users,
    orgs: [org1, org2],
    memberships,
    joinRequests: [],
    visits,
    passes,
    requests,
    equipment,
    watchlist,
    alerts,
    audit,
    emergencies: [],
    devices: [],
    pushes: [],
    messages: [],
    settings: { [org1.id]: settingsFor(org1), [org2.id]: settingsFor(org2) },
    reportSchedules: {},
    playbooks: {},
    accessTokens: new Map(),
    refreshTokens: new Map(),
    revokedRefreshTokens: new Map(),
    resetTokens: new Map(),
    resetRequests: new Map(),
    idempotency: new Map(),
    seq: 1000,
  };
}

function hhmm(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

type SeedEquipment = Omit<S.EquipmentPass, 'orgId' | 'driverIdMasked' | 'qrToken' | 'entryPhotoKeys' | 'returnPhotoKey' | 'note' | 'closedAt' | 'returns' | 'endOfDayFlaggedAt' | 'syncedAt'> &
  Partial<Pick<S.EquipmentPass, 'note' | 'closedAt'>> & { cnic: string; createdById: string; mismatchAlertedAt?: string };

function seedEquipment(orgId: string, e: SeedEquipment): DbEquipment {
  const { cnic, mismatchAlertedAt, ...rest } = e;
  const closed = e.status !== 'out_on_site';
  return {
    ...rest,
    orgId,
    qrToken: `qr.${e.id}.signed`,
    driverIdMasked: maskIdNumber(cnic),
    driverIdCipher: encryptId(orgId, cnic),
    driverIdHash: hashId(orgId, cnic),
    entryPhotoKeys: [],
    returnPhotoKey: null,
    note: e.note ?? null,
    closedAt: e.closedAt ?? null,
    returns: closed
      ? [
          {
            at: e.closedAt!,
            byName: 'Imran Shah',
            driverName: null,
            counts: e.items.map((i) => ({ itemId: i.id, qty: i.qtyReturned ?? 0 })),
            vehicleChecks: [true, true, true],
            photoKey: null,
            note: e.note ?? null,
            partial: false,
            syncedAt: null,
          },
        ]
      : [],
    endOfDayFlaggedAt: null,
    syncedAt: null,
    mismatchAlertedAt: mismatchAlertedAt ?? null,
  };
}

export const db: { current: Db } = { current: createSeedDb() };

export function resetDb(now?: Date): Db {
  db.current = createSeedDb(now);
  return db.current;
}

export function nextId(prefix: string): string {
  db.current.seq += 1;
  return `${prefix}_${db.current.seq}`;
}
