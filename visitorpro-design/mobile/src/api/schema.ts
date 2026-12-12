/**
 * API contract for /v1 (PRD sections 8 and 11).
 *
 * Hand-written until the backend publishes /v1/openapi.json; then this file is replaced by types
 * generated from that OpenAPI file, and the client and mock server keep the same shapes.
 * ID numbers never travel in full: responses only carry masked values (PRD section 9).
 */
import type { OrgType, Playbook } from '@/features/playbooks/types';
import type { Role } from '@/lib/permissions';

export type ISODateTime = string;

export type ErrorCode =
  | 'network'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'validation'
  | 'conflict'
  | 'locked_out'
  | 'last_admin'
  | 'idempotency_key_required'
  | 'wrong_org'
  | 'username_taken'
  | 'email_taken'
  | 'org_name_taken'
  | 'invalid_code'
  | 'member_disabled'
  | 'watchlist_match'
  | 'consent_required'
  | 'id_required'
  | 'photo_required'
  | 'equipment_photo_required'
  | 'note_required'
  | 'visitor_on_site'
  | 'wrong_password'
  | 'equipment_open'
  | 'pass_revoked'
  | 'emergency_ended'
  | 'invalid_reset_link'
  | 'rate_limited'
  | 'already_checked_in'
  | 'already_checked_out'
  | 'account_exists'
  | 'identity_taken'
  | 'invalid_google_token'
  | 'google_email_unverified'
  | 'google_not_configured'
  | 'google_unavailable'
  | 'unknown';

/** Every error body is {code, message}; the app maps code to a friendly sentence. */
export type ErrorBody = { code: ErrorCode; message: string };

/** Cursor pagination on every list. */
export type Page<T> = { items: T[]; nextCursor: string | null };
export type PageQuery = { cursor?: string; limit?: number };

// ---------- Auth ----------
export type User = {
  id: string;
  username: string;
  name: string;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  title: string | null;
  /** One of the preset avatar colours picked during onboarding, or null for the default. */
  avatarPreset: number | null;
};
/** Contract addition for Milestone 2 (not in PRD section 11): GET and PATCH /me. */
export type UpdateMeInput = Partial<Pick<User, 'name' | 'phone' | 'title' | 'avatarPreset'>>;
/** Contract addition for Milestone 2: POST /auth/change-password. */
export type ChangePasswordInput = { currentPassword: string; newPassword: string };
/** Milestone 8: always answered 202, whether or not an account has the email (no account discovery). */
/** Exactly one of the two: people sign in with a username, so either finds the account. */
export type ForgotPasswordInput = { email: string } | { username: string };
/** The token comes from the emailed link; single use, 30 minutes. */
export type ResetPasswordInput = { token: string; newPassword: string };
export type AuthTokens = { accessToken: string; refreshToken: string; expiresIn: number };
export type AuthResponse = { user: User; tokens: AuthTokens };
/** Sign in with Google (POST /auth/google); created: a new account was made, onboarding comes next. */
export type GoogleSignInInput = { idToken: string };
export type GoogleAuthResponse = AuthResponse & { created: boolean };
export type SignupInput = { username: string; email: string; password: string; name: string; phone?: string };
export type LoginInput = { username: string; password: string };

// ---------- Organizations and members ----------
export type PhotoPolicy = 'off' | 'optional' | 'required';
export type RetentionDays = 30 | 90 | 180 | 365;
export type OrgSize = '1-10' | '11-50' | '51-200' | '200+';
export type Site = { id: string; orgId: string; name: string };
export type Organization = {
  id: string;
  name: string;
  code: string;
  type: OrgType;
  size: OrgSize;
  photoPolicy: PhotoPolicy;
  retentionDays: RetentionDays;
  sites: Site[];
};
export type MyOrganization = Organization & { role: Role; siteId: string | null };
export type CreateOrgInput = { name: string; type: OrgType; size: OrgSize; siteName: string };
export type UpdateOrgInput = Partial<Pick<Organization, 'name' | 'type' | 'size' | 'photoPolicy'>>;
export type JoinOrgInput = { code: string };

export type Member = { userId: string; username: string; name: string; role: Role; siteId: string | null; active: boolean };
export type AddMemberInput = { username: string; role: Role; siteId?: string | null };
export type UpdateMemberInput = Partial<Pick<Member, 'role' | 'siteId' | 'active'>>;
export type JoinRequestStatus = 'pending' | 'approved' | 'declined';
export type JoinRequest = {
  id: string;
  orgId: string;
  orgName: string;
  userId: string;
  username: string;
  name: string;
  status: JoinRequestStatus;
  createdAt: ISODateTime;
};
export type JoinDecisionInput = { decision: 'approve' | 'decline'; role?: Role };
/**
 * Milestone 7: GET /members/lookup?username= (admin). Finds a VisitorPro account to add to the team;
 * `member` says whether they already belong to this organization. 404 not_found when no account has it.
 */
export type MemberLookup = { username: string; name: string; member: boolean };
/** Milestone 7: POST /orgs/:id/code (admin) makes a new join code; the old one stops working. */
export type JoinCodeResponse = { code: string };

// ---------- Visitors and visits ----------
export type IdType = 'cnic' | 'passport' | 'licence';
export type VisitStatus = 'expected' | 'on_site' | 'left' | 'overstay' | 'declined';
export type VisitorSummary = {
  id: string;
  name: string;
  phone: string;
  company: string;
  idType: IdType | null;
  /** Always masked, e.g. ·····-·······-4821. */
  idNumberMasked: string | null;
};
export type Visit = {
  id: string;
  orgId: string;
  visitor: VisitorSummary;
  hostId: string | null;
  hostName: string | null;
  siteId: string;
  purpose: string;
  scenario: string | null;
  status: VisitStatus;
  expectedAt: ISODateTime | null;
  inAt: ISODateTime | null;
  outAt: ISODateTime | null;
  consentAt: ISODateTime | null;
  passNumber: string | null;
  /** Who registered the visit; staff may reveal IDs of visitors they registered or host. */
  registeredById: string | null;
  /** Answers to the scenario's extra fields (label -> value), when the visit started from a scenario. */
  scenarioDetails?: Record<string, string> | null;
};
/** One line of the visit timeline (Milestone 3 contract addition). */
export type VisitEventType = 'expected' | 'registered' | 'checked_in' | 'checked_out' | 'overstay' | 'id_viewed' | 'watchlist_override';
/** `at` is when it happened on the phone; `syncedAt` is when an offline action reached the server (null when sent live). */
export type VisitEvent = {
  type: VisitEventType;
  at: ISODateTime;
  byName: string | null;
  syncedAt: ISODateTime | null;
  /** The site (gate) where a check-in or check-out was recorded, when known. */
  gateName?: string | null;
};
/** GET /visits/:id returns the visit with its timeline, pass and any open equipment pass. */
export type VisitDetail = Visit & {
  timeline: VisitEvent[];
  pass: Pass | null;
  photoKey: string | null;
  idImageKey: string | null;
  /** An equipment pass still out on site blocks check-out (UC-09). */
  openEquipment: { id: string; number: string } | null;
  /** Every equipment pass linked to the visit, newest first (the link works from both sides). */
  equipment: { id: string; number: string; status: EquipmentStatus }[];
};
/** GET /visits/counts?q= : one count per filter chip, for the current search. */
export type VisitCounts = Record<VisitStatusFilter, number>;
/** GET /visits/summary : the home screen cards. */
export type VisitSummary = {
  onSite: number;
  expected: number;
  leftToday: number;
  overstay: number;
  capacity: number | null;
  pendingRequests: number;
  staffOnDuty: number;
  activePasses: number;
  openAlerts: number;
  /** Average length of today's finished visits, in minutes; null before the first check-out. */
  avgVisitMinutes: number | null;
  recent: Visit[];
};
/** POST /visits/check : before registering, look for duplicates and watchlist matches. */
export type RegistrationCheckInput = { name: string; phone: string; idType?: IdType; idNumber?: string };
export type RegistrationCheck = {
  /** Visitors with the same phone or the same ID (compared by hash) who are inside or were registered today. */
  duplicates: Visit[];
  watchlist: { reason: string } | null;
};
export type CreateVisitResponse = { visit: Visit; pass: Pass };
/** POST /visits/:id/reveal-id : the full number, after an audit entry is written. */
export type RevealIdResponse = { idNumber: string };
export type Host = { id: string; name: string };
export type VisitStatusFilter = 'all' | 'on_site' | 'expected' | 'left' | 'overstay';
/** W2: a time window on the visit's time (in, else expected, else registered): from <= t < to. */
export type VisitWindow = { from?: ISODateTime; to?: ISODateTime };
export type ListVisitsQuery = PageQuery & VisitWindow & { status?: VisitStatusFilter; q?: string };
export type VisitCountsQuery = VisitWindow & { q?: string };
/** GET /visits/export (W2): the list's filters, as CSV. */
export type ExportVisitsQuery = VisitWindow & { status?: VisitStatusFilter; q?: string };
export type CreateVisitInput = {
  visitor: { name: string; phone: string; company?: string; idType?: IdType; idNumber?: string };
  hostId?: string;
  purpose: string;
  scenario?: string;
  /** Answers to the scenario's extra fields (label -> value). */
  scenarioDetails?: Record<string, string>;
  siteId?: string;
  consent: boolean;
  /** Milestone 8: the version of the consent text the visitor accepted (stored with consentAt). */
  consentVersion?: string;
  photoKey?: string;
  idImageKey?: string;
  /** Set when a guard overrides a watchlist match; the note is logged (PRD section 9). */
  watchlistOverrideNote?: string;
  /** Local time of a registration saved offline; the server keeps it and records the sync time. */
  at?: ISODateTime;
};
/** Offline-queued check-ins keep the device time (PRD section 11). */
export type CheckInOutInput = { at?: ISODateTime; gate?: string };

// ---------- Pre-booking and passes ----------
export type InviteChannel = 'whatsapp' | 'sms' | 'email';
export type CreateInviteInput = {
  name: string;
  phone: string;
  email?: string;
  company?: string;
  purpose: string;
  expectedAt: ISODateTime;
  channel: InviteChannel;
  hostId?: string;
};
export type PassStatus = 'active' | 'used' | 'expired' | 'revoked';
export type Pass = {
  id: string;
  orgId: string;
  visitId: string;
  number: string;
  qrToken: string;
  siteId: string;
  validFrom: ISODateTime;
  validTo: ISODateTime;
  status: PassStatus;
};
/** `deliveredVia` differs from the channel asked for when WhatsApp failed and SMS was used (UC-06). */
export type InviteResponse = { visit: Visit; pass: Pass; deliveredVia: InviteChannel; share: ShareMessage | null };
/**
 * A WhatsApp or SMS invite for this phone to send: the server is set to let staff phones send them
 * (PHONE_MESSAGES=device). The app opens WhatsApp or the SMS app with it filled in. The text holds
 * the one-time code: never store or log it. Null for email, or when the server sends them itself.
 */
export type ShareMessage = { channel: 'whatsapp' | 'sms'; phone: string; text: string };

/** `expired` also covers an active pass whose window has ended. */
export type PassStatusFilter = 'all' | 'active' | 'used' | 'expired' | 'revoked';
export type ListPassesQuery = PageQuery & { status?: PassStatusFilter; q?: string };
/** GET /passes item: the pass with who it is for. Status is the effective one (an ended window reads expired). */
export type PassListItem = Pass & { visitorName: string; company: string | null; hostName: string | null; visitStatus: VisitStatus };
export type PassCounts = Record<PassStatusFilter, number>;
/** GET /passes/:id */
export type PassDetail = PassListItem & {
  siteName: string;
  purpose: string;
  deliveredVia: InviteChannel | null;
  /** Milestone 7: the member who issued the pass (registered the walk-in or sent the invite). Staff may revoke only their own. */
  issuedById: string | null;
  /** Milestone 7: channels the invite can be resent by (email only when the visitor gave an address). */
  resendChannels: InviteChannel[];
  /** Milestone 7: why the pass was revoked, and by whom; null unless revoked. */
  revokedReason: string | null;
  revokedByName: string | null;
};
/** Milestone 7: POST /passes/:id/revoke. A reason is required (400 validation); only an active pass can be revoked (409 conflict). */
export type RevokePassInput = { reason: string };
/** Milestone 7: POST /passes/:id/resend, by the same channel or another. Returns the pass and how it was delivered (WhatsApp may fall back to SMS). */
export type ResendPassInput = { channel: InviteChannel };
export type ResendPassResponse = { pass: PassDetail; deliveredVia: InviteChannel; share: ShareMessage | null };

/**
 * Scan results (FR-12). `not_yet_valid`: more than the early-arrival grace before the window opens.
 * `used`: the visit is over. A valid pass of a visitor already on site is valid with action check_out.
 */
export type ScanResultKind = 'valid' | 'expired' | 'not_yet_valid' | 'wrong_site' | 'blocked' | 'not_found' | 'used';
export type ScanAction = 'check_in' | 'check_out';
export type ScanResult = {
  result: ScanResultKind;
  pass: Pass | null;
  visit: Visit | null;
  /** What a confirm does, only when the result is valid. */
  action: ScanAction | null;
  /** Why a pass is blocked. */
  blockedBy: 'revoked' | 'watchlist' | null;
};
/** `siteId` is the gate the phone scans at; null for members who work at every site. */
export type ScanInput = { token: string; siteId: string | null };
/** `code` is the visitor's one-time code (single use) or the pass number. */
export type LookupCodeInput = { code: string; siteId: string | null };

/**
 * GET /passes/gate-list: what a gate phone keeps for offline scans (PRD section 10). It carries a
 * SHA-256 of each QR token, never the token, and no ID data.
 */
export type GatePass = {
  id: string;
  visitId: string;
  number: string;
  tokenHash: string;
  siteId: string;
  validFrom: ISODateTime;
  validTo: ISODateTime;
  status: PassStatus;
  visitStatus: VisitStatus;
  visitorName: string;
  company: string | null;
  hostName: string | null;
  /** On the watchlist at the time the list was made. */
  blocked: boolean;
};
export type GateList = { generatedAt: ISODateTime; passes: GatePass[] };

// ---------- Requests ----------
export type RequestStatus = 'pending' | 'approved' | 'declined';
export type VisitorRequest = {
  id: string;
  /** The visit an approval created (expected, with a pass); null until approved. */
  visitId: string | null;
  visitorName: string;
  company: string;
  purpose: string;
  hostName: string;
  expectedAt: ISODateTime;
  requestedAt: ISODateTime;
  status: RequestStatus;
  /** Set once decided. */
  decidedByName: string | null;
  decidedAt: ISODateTime | null;
  /** Why it was declined (required for a decline). */
  reason: string | null;
  /** The pass sent to the visitor on approval. */
  passNumber: string | null;
};
/** A decline needs a reason. Approving creates the visit and pass and notifies the gate and the visitor. */
export type RequestDecisionInput = { decision: 'approve' | 'decline'; reason?: string };

// ---------- Equipment ----------
export type EquipmentStatus = 'out_on_site' | 'verified' | 'issue';
export type EquipmentTab = 'out' | 'verified' | 'issues';
export type EquipmentDirection = 'in' | 'out';
/** `qtyReturned`: counted back so far over every return check (null before the first one). */
export type EquipmentItem = { id: string; name: string; qtyExpected: number; qtyReturned: number | null };
/** One return check: a partial return keeps the pass open with the remaining items. */
export type EquipmentReturn = {
  at: ISODateTime;
  byName: string;
  /** The driver on the way out when it changed since entry (PRD section 5 edge case). */
  driverName: string | null;
  counts: { itemId: string; qty: number }[];
  vehicleChecks: [boolean, boolean, boolean];
  photoKey: string | null;
  note: string | null;
  partial: boolean;
  /** When a return check saved offline reached the server (null when sent live). */
  syncedAt: ISODateTime | null;
};
export type EquipmentPass = {
  id: string;
  orgId: string;
  /** The visit the vehicle came with, if any; its check-out waits for this pass. */
  visitId: string | null;
  /** The linked visitor's name, for the link on the pass screen. */
  visitName: string | null;
  number: string;
  qrToken: string;
  driverName: string;
  /** Masked (rule 1); the full number needs POST /equipment/:id/reveal-id, which is audited. */
  driverIdMasked: string;
  phone: string;
  /** Normalized: upper case, letters and digits joined with a dash (LEA-5521). */
  plate: string;
  vehicleType: string;
  people: number;
  helper: string | null;
  purpose: string;
  scenario: string | null;
  direction: EquipmentDirection;
  status: EquipmentStatus;
  items: EquipmentItem[];
  entryPhotoKeys: string[];
  returnPhotoKey: string | null;
  note: string | null;
  createdAt: ISODateTime;
  createdByName: string;
  closedAt: ISODateTime | null;
  returns: EquipmentReturn[];
  /** Set when the pass was still out on site after the end-of-day time (alerted once). */
  endOfDayFlaggedAt: ISODateTime | null;
  /** When the pass was created offline, when it reached the server. */
  syncedAt: ISODateTime | null;
};
export type EquipmentPhotoKind = 'vehicle' | 'load';
export type CreateEquipmentInput = {
  visitId?: string;
  driverName: string;
  driverCnic: string;
  phone: string;
  plate: string;
  vehicleType: string;
  people: number;
  helper?: string;
  purpose: string;
  scenario?: string;
  direction: EquipmentDirection;
  items: { name: string; qty: number }[];
  /** Vehicle and load photos, in that order (both needed when the photo policy is required). */
  entryPhotoKeys?: string[];
  /** Local time of a pass created offline. */
  at?: ISODateTime;
};
export type ReturnCheckInput = {
  /** What came back in this check, per item (not the running total). */
  items: { itemId: string; qtyReturned: number }[];
  vehicleChecks: [boolean, boolean, boolean];
  returnPhotoKey?: string;
  /** Required when a count differs or a vehicle check fails. */
  note?: string;
  /** Driver on the way out, when it changed since entry. */
  driverName?: string;
  /** Keep the pass open with the remaining items (counts at most what is still out). */
  partial?: boolean;
  /** Local time of a return check saved offline. */
  at?: ISODateTime;
};
export type ReopenEquipmentInput = { reason: string };
export type ListEquipmentQuery = PageQuery & { tab?: EquipmentTab; q?: string; direction?: EquipmentDirection };
export type EquipmentCounts = Record<EquipmentTab, number>;

// ---------- Watchlist, alerts, emergency ----------
/** `reason` is display text; `reasonCode` and `note` are what was chosen. Never the full ID number. */
export type WatchlistEntry = {
  id: string;
  name: string | null;
  idNumberMasked: string | null;
  reasonCode: WatchlistReason;
  note: string | null;
  reason: string;
  createdBy: string;
  createdByName: string;
  createdAt: ISODateTime;
};
/** A name or an ID number (or both), and the reason; `note` is required when the reason is other. */
export type AddWatchlistInput = { name?: string; idNumber?: string; reason: WatchlistReason; note?: string };
export type WatchlistReason = 'banned' | 'failed_id' | 'safety' | 'other';
/** `unreturned`: an equipment pass still out on site after the end-of-day time. */
export type AlertType = 'overstay' | 'watchlist' | 'mismatch' | 'emergency' | 'request' | 'unreturned';
/** What tapping an alert opens. `id` is null for lists (all requests). */
export type AlertTargetType = 'visit' | 'pass' | 'equipment' | 'emergency' | 'requests' | 'watchlist';
export type AlertTarget = { type: AlertTargetType; id: string | null };
/** `readAt` is the caller's own read state: every member reads alerts for themselves. */
export type Alert = { id: string; type: AlertType; targetId: string; target: AlertTarget; title: string; body: string; at: ISODateTime; readAt: ISODateTime | null };
export type ListAlertsQuery = PageQuery & { unread?: boolean };
export type AlertCount = { unread: number };

/** POST /devices: the phone's push token, registered after sign-in when notifications are allowed. */
export type DevicePlatform = 'ios' | 'android' | 'web';
export type RegisterDeviceInput = { token: string; platform: DevicePlatform };
/** The data every push carries: where a tap goes, and the organization it belongs to. */
export type PushData = { url: string; orgId: string; alertId?: string; type?: AlertType | 'request_decided' | 'emergency_ended' };

export type RollCallEntry = {
  visitId: string;
  name: string;
  company: string;
  hostName: string | null;
  safe: boolean;
  /** Who marked the person safe and when (the phone's time, for marks made offline). */
  markedByName: string | null;
  markedAt: ISODateTime | null;
};
export type RollCall = {
  eventId: string;
  startedAt: ISODateTime;
  startedByName: string;
  endedAt: ISODateTime | null;
  entries: RollCallEntry[];
  /** When this list was produced by the server. */
  syncedAt: ISODateTime;
};
/** GET /emergency: whether an emergency is on, for the banner every member sees. */
export type EmergencyStatus = { active: boolean; eventId: string | null; startedAt: ISODateTime | null; startedByName: string | null; accounted: number; total: number };
/** `eventId` ties a queued mark to its emergency: a mark for one that has ended is rejected (409 emergency_ended). */
export type MarkSafeInput = { visitId: string; safe: boolean; eventId?: string; at?: ISODateTime };
export type EmergencySummary = RollCall & { endedAt: ISODateTime; endedByName: string; durationMinutes: number; accounted: number; total: number; notAccounted: RollCallEntry[] };

// ---------- Reports, audit, files, settings ----------
export type ReportRange = 'daily' | 'weekly' | 'monthly';
export type ReportTotals = { visitors: number; checkedIn: number; checkedOut: number; pending: number };
/**
 * GET /reports. Daily: today by two-hour slot; weekly: the last 7 days by day; monthly: the last 30
 * days by week. Milestone 7: `previous` holds the same totals for the period before, for the change
 * shown on each tile; `from` and `to` bound the period.
 */
export type Report = {
  range: ReportRange;
  from: ISODateTime;
  to: ISODateTime;
  totals: ReportTotals;
  previous: ReportTotals;
  traffic: { label: string; count: number }[];
};
export type AuditType = 'id_access' | 'passes' | 'admin';
export type AuditEntry = { id: string; actorId: string; actorName: string; action: string; type: AuditType; targetType: string; targetId: string; summary: string; at: ISODateTime };
/** W5: the organization's playbook: its type's defaults, or the organization's own edit of them. */
export type OrgPlaybook = { playbook: Playbook; customized: boolean; updatedAt: ISODateTime | null; updatedByName: string | null };
/** W5: the editable parts of a playbook (the label, colour, tagline and live rule belong to the type). */
export type UpdatePlaybookInput = Pick<Playbook, 'purposes' | 'equipmentPurposes' | 'rules' | 'scenarios'>;
/** W4: audit search. q matches the summary, the actor's name or the action; from <= at < to (ISO times). */
export type AuditFilters = { type?: AuditType; q?: string; from?: ISODateTime; to?: ISODateTime };
/**
 * W4: a scheduled report email. Recipients are user ids of active admins. Sent at 07:00 (server time
 * zone) after the period closes: daily each morning, weekly on Mondays, monthly on the 1st.
 */
export type ReportSchedule = { range: ReportRange; enabled: boolean; recipients: string[]; nextRunAt: ISODateTime | null; lastSentAt: ISODateTime | null };
export type UpdateReportScheduleInput = { enabled: boolean; recipients: string[] };
export type ExportResponse = { url: string; expiresIn: number };
export type UploadPurpose = 'id_image' | 'visitor_photo' | 'equipment_entry' | 'equipment_return' | 'avatar';
export type SignUploadInput = { purpose: UploadPurpose; contentType: 'image/jpeg' | 'image/png' };
export type SignedUpload = { key: string; uploadUrl: string; expiresIn: number };
export type SignedFile = { url: string; expiresIn: number };
export type Settings = {
  requireIdScan: boolean;
  requirePhoto: boolean;
  hostApproval: boolean;
  consent: boolean;
  overstayAlerts: boolean;
  watchlistScreening: boolean;
  retentionDays: RetentionDays;
  photoPolicy: PhotoPolicy;
  /** Most visitors on site at once, shown on the home card; null for no limit. */
  capacity: number | null;
  /** End of the working day (HH:mm, the site's local time): equipment still out after it is flagged. */
  endOfDay: string;
};
