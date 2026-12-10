import { ApiError, isErrorBody } from './errors';
import type * as S from './schema';

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type ApiClientOptions = {
  /** e.g. https://api.visitorpro.app/v1 */
  baseUrl: string;
  fetch: FetchLike;
  /** Current access token, or null when signed out. Tokens live in secure storage (Milestone 2). */
  getAccessToken: () => string | null | Promise<string | null>;
  /** Active organization; sent as X-Org-Id on every org-scoped route. */
  getOrgId: () => string | null;
  /** Called once on a 401; return true when a new access token is available to retry with. */
  refreshSession?: () => Promise<boolean>;
  /** Sees every API error, e.g. to sign out a disabled member. */
  onError?: (error: ApiError) => void;
  newIdempotencyKey: () => string;
};

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
type Query = Record<string, string | number | undefined | null>;

export type RequestOptions = {
  query?: Query;
  body?: unknown;
  /** Public routes (sign-up, log-in, refresh) send no bearer token. */
  auth?: boolean;
  /** Org-scoped routes send X-Org-Id. */
  org?: boolean;
  /** Send this organization instead of the active one (onboarding sets up a new org before switching to it). */
  orgId?: string;
  /** Reuse a key when retrying the same write (offline queue). A new key is made otherwise. */
  idempotencyKey?: string;
  /** Return the body as text (CSV export). */
  text?: boolean;
};

export function buildUrl(baseUrl: string, path: string, query?: Query): string {
  const qs = Object.entries(query ?? {})
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return `${baseUrl.replace(/\/$/, '')}${path}${qs ? `?${qs}` : ''}`;
}

export function createApiClient(options: ApiClientOptions) {
  async function send<T>(method: Method, path: string, opts: RequestOptions = {}, retried = false): Promise<T> {
    const { query, body, auth = true, org = true, text = false } = opts;
    const headers: Record<string, string> = { Accept: text ? 'text/csv' : 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (auth) {
      const token = await options.getAccessToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    }
    if (auth && org) {
      const orgId = opts.orgId ?? options.getOrgId();
      if (orgId) headers['X-Org-Id'] = orgId;
    }
    // Rule 4: every write carries an idempotency key, stable across a retry of the same call.
    const idempotencyKey = method === 'GET' ? undefined : (opts.idempotencyKey ?? options.newIdempotencyKey());
    if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;

    let res: Response;
    try {
      res = await options.fetch(buildUrl(options.baseUrl, path, query), {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      const error = new ApiError('network', 'Network request failed', 0);
      options.onError?.(error);
      throw error;
    }

    if (res.status === 401 && auth && !retried && options.refreshSession) {
      if (await options.refreshSession()) {
        return send<T>(method, path, { ...opts, idempotencyKey }, true);
      }
    }

    if (!res.ok) {
      let payload: unknown = null;
      try {
        payload = await res.json();
      } catch {
        payload = null;
      }
      const error = isErrorBody(payload)
        ? new ApiError(payload.code, payload.message, res.status)
        : new ApiError('unknown', `Request failed with ${res.status}`, res.status);
      options.onError?.(error);
      throw error;
    }
    if (res.status === 204) return undefined as T;
    const raw = await res.text();
    if (text) return raw as T;
    // 202 Accepted and other answers may come without a body.
    return (raw ? JSON.parse(raw) : undefined) as T;
  }

  const get = <T>(path: string, query?: Query, opts?: RequestOptions) => send<T>('GET', path, { ...opts, query });
  const post = <T>(path: string, body?: unknown, opts?: RequestOptions) => send<T>('POST', path, { ...opts, body: body ?? {} });
  const patch = <T>(path: string, body: unknown, opts?: RequestOptions) => send<T>('PATCH', path, { ...opts, body });
  const put = <T>(path: string, body: unknown, opts?: RequestOptions) => send<T>('PUT', path, { ...opts, body });
  const del = <T>(path: string, opts?: RequestOptions) => send<T>('DELETE', path, opts);
  const id = (value: string) => encodeURIComponent(value);

  return {
    request: send,
    auth: {
      signup: (input: S.SignupInput) => post<S.AuthResponse>('/auth/signup', input, { auth: false }),
      login: (input: S.LoginInput) => post<S.AuthResponse>('/auth/login', input, { auth: false }),
      google: (input: S.GoogleSignInInput) => post<S.GoogleAuthResponse>('/auth/google', input, { auth: false }),
      refresh: (refreshToken: string) => post<S.AuthTokens>('/auth/refresh', { refreshToken }, { auth: false }),
      logout: (refreshToken: string) => post<void>('/auth/logout', { refreshToken }, { org: false }),
      changePassword: (input: S.ChangePasswordInput) => post<void>('/auth/change-password', input, { org: false }),
      forgotPassword: (input: S.ForgotPasswordInput) => post<void>('/auth/password/forgot', input, { auth: false }),
      resetPassword: (input: S.ResetPasswordInput) => post<void>('/auth/password/reset', input, { auth: false }),
    },
    me: {
      get: () => get<S.User>('/me', undefined, { org: false }),
      update: (input: S.UpdateMeInput) => patch<S.User>('/me', input, { org: false }),
      connectGoogle: (input: S.GoogleSignInInput) => post<void>('/me/google', input, { org: false }),
    },
    orgs: {
      create: (input: S.CreateOrgInput, idempotencyKey?: string) => post<S.MyOrganization>('/orgs', input, { org: false, idempotencyKey }),
      mine: () => get<S.MyOrganization[]>('/orgs/mine', undefined, { org: false }),
      update: (orgId: string, input: S.UpdateOrgInput) => patch<S.Organization>(`/orgs/${id(orgId)}`, input),
      join: (input: S.JoinOrgInput) => post<S.JoinRequest>('/orgs/join', input, { org: false }),
      myJoinRequests: () => get<S.JoinRequest[]>('/orgs/join', undefined, { org: false }),
      newJoinCode: (orgId: string, opts?: RequestOptions) => post<S.JoinCodeResponse>(`/orgs/${id(orgId)}/code`, undefined, opts),
    },
    members: {
      list: (q?: S.PageQuery) => get<S.Page<S.Member>>('/members', q),
      lookup: (username: string) => get<S.MemberLookup>('/members/lookup', { username }),
      add: (input: S.AddMemberInput) => post<S.Member>('/members', input),
      update: (userId: string, input: S.UpdateMemberInput) => patch<S.Member>(`/members/${id(userId)}`, input),
      remove: (userId: string) => del<void>(`/members/${id(userId)}`),
      joinRequests: () => get<S.Page<S.JoinRequest>>('/join-requests'),
      decideJoin: (requestId: string, input: S.JoinDecisionInput) =>
        post<S.JoinRequest>(`/join-requests/${id(requestId)}/decision`, input),
    },
    visits: {
      list: (q?: S.ListVisitsQuery) => get<S.Page<S.Visit>>('/visits', q),
      get: (visitId: string) => get<S.VisitDetail>(`/visits/${id(visitId)}`),
      /** A search string (the app), or the search with a time window (the web console). */
      counts: (q?: string | S.VisitCountsQuery) => get<S.VisitCounts>('/visits/counts', typeof q === 'string' ? (q ? { q } : undefined) : q),
      summary: () => get<S.VisitSummary>('/visits/summary'),
      exportCsv: (q?: S.ExportVisitsQuery) => get<string>('/visits/export', q, { text: true }),
      check: (input: S.RegistrationCheckInput) => post<S.RegistrationCheck>('/visits/check', input),
      create: (input: S.CreateVisitInput, opts?: RequestOptions) => post<S.CreateVisitResponse>('/visits', input, opts),
      revealId: (visitId: string) => post<S.RevealIdResponse>(`/visits/${id(visitId)}/reveal-id`),
      hosts: () => get<S.Host[]>('/hosts'),
      checkIn: (visitId: string, input: S.CheckInOutInput = {}, opts?: RequestOptions) =>
        post<S.Visit>(`/visits/${id(visitId)}/check-in`, input, opts),
      checkOut: (visitId: string, input: S.CheckInOutInput = {}, opts?: RequestOptions) =>
        post<S.Visit>(`/visits/${id(visitId)}/check-out`, input, opts),
    },
    invites: {
      create: (input: S.CreateInviteInput, opts?: RequestOptions) => post<S.InviteResponse>('/invites', input, opts),
    },
    passes: {
      list: (q?: S.ListPassesQuery) => get<S.Page<S.PassListItem>>('/passes', q),
      counts: (q?: string) => get<S.PassCounts>('/passes/counts', q ? { q } : undefined),
      get: (passId: string) => get<S.PassDetail>(`/passes/${id(passId)}`),
      gateList: () => get<S.GateList>('/passes/gate-list'),
      scan: (input: S.ScanInput, opts?: RequestOptions) => post<S.ScanResult>('/passes/scan', input, opts),
      lookupCode: (input: S.LookupCodeInput, opts?: RequestOptions) => post<S.ScanResult>('/passes/lookup-code', input, opts),
      revoke: (passId: string, input: S.RevokePassInput, opts?: RequestOptions) => post<S.PassDetail>(`/passes/${id(passId)}/revoke`, input, opts),
      resend: (passId: string, input: S.ResendPassInput, opts?: RequestOptions) => post<S.ResendPassResponse>(`/passes/${id(passId)}/resend`, input, opts),
    },
    requests: {
      list: (q?: S.PageQuery) => get<S.Page<S.VisitorRequest>>('/requests', q),
      decide: (requestId: string, input: S.RequestDecisionInput, opts?: RequestOptions) =>
        post<S.VisitorRequest>(`/requests/${id(requestId)}/decision`, input, opts),
    },
    equipment: {
      list: (q?: S.ListEquipmentQuery) => get<S.Page<S.EquipmentPass>>('/equipment', q),
      counts: (q?: string) => get<S.EquipmentCounts>('/equipment/counts', { q }),
      get: (passId: string) => get<S.EquipmentPass>(`/equipment/${id(passId)}`),
      create: (input: S.CreateEquipmentInput, opts?: RequestOptions) => post<S.EquipmentPass>('/equipment', input, opts),
      returnCheck: (passId: string, input: S.ReturnCheckInput, opts?: RequestOptions) =>
        post<S.EquipmentPass>(`/equipment/${id(passId)}/return-check`, input, opts),
      reopen: (passId: string, input: S.ReopenEquipmentInput, opts?: RequestOptions) =>
        post<S.EquipmentPass>(`/equipment/${id(passId)}/reopen`, input, opts),
      revealDriverId: (passId: string) => post<S.RevealIdResponse>(`/equipment/${id(passId)}/reveal-id`),
    },
    devices: {
      register: (input: S.RegisterDeviceInput) => post<void>('/devices', input),
      remove: (token: string) => del<void>(`/devices/${id(token)}`),
    },
    watchlist: {
      list: (q?: S.PageQuery) => get<S.Page<S.WatchlistEntry>>('/watchlist', q),
      add: (input: S.AddWatchlistInput, opts?: RequestOptions) => post<S.WatchlistEntry>('/watchlist', input, opts),
      remove: (entryId: string, opts?: RequestOptions) => del<void>(`/watchlist/${id(entryId)}`, opts),
    },
    alerts: {
      list: (q?: S.ListAlertsQuery) => get<S.Page<S.Alert>>('/alerts', q ? { ...q, unread: q.unread ? 'true' : undefined } : undefined),
      count: () => get<S.AlertCount>('/alerts/count'),
      markRead: (alertId: string) => post<S.Alert>(`/alerts/${id(alertId)}/read`),
      markAllRead: () => post<S.AlertCount>('/alerts/read-all'),
    },
    emergency: {
      status: () => get<S.EmergencyStatus>('/emergency'),
      start: (opts?: RequestOptions) => post<S.RollCall>('/emergency/start', undefined, opts),
      rollCall: () => get<S.RollCall>('/emergency/roll-call'),
      markSafe: (input: S.MarkSafeInput, opts?: RequestOptions) => post<S.RollCall>('/emergency/mark-safe', input, opts),
      alertSecurity: (opts?: RequestOptions) => post<S.AlertCount>('/emergency/alert-security', undefined, opts),
      end: (opts?: RequestOptions) => post<S.EmergencySummary>('/emergency/end', undefined, opts),
    },
    reports: {
      get: (range: S.ReportRange) => get<S.Report>('/reports', { range }),
      export: (range: S.ReportRange) => get<S.ExportResponse>('/reports/export', { range }),
      /** W4: the scheduled report emails, daily, weekly and monthly in that order. */
      schedules: () => get<S.ReportSchedule[]>('/reports/schedules'),
      updateSchedule: (range: S.ReportRange, input: S.UpdateReportScheduleInput, opts?: RequestOptions) =>
        put<S.ReportSchedule>(`/reports/schedules/${id(range)}`, input, opts),
    },
    audit: {
      list: (q?: S.PageQuery & S.AuditFilters) => get<S.Page<S.AuditEntry>>('/audit', q),
      /** A type alone (the app) or the console's filters. */
      exportCsv: (f?: S.AuditType | S.AuditFilters) => get<string>('/audit/export', typeof f === 'string' ? { type: f } : f, { text: true }),
    },
    files: {
      signUpload: (input: S.SignUploadInput, opts?: RequestOptions) => post<S.SignedUpload>('/uploads/sign', input, opts),
      /** PUTs the file to the signed URL from signUpload. The URL carries the authorization, so no token is sent. */
      put: async (uploadUrl: string, body: Blob, contentType: S.SignUploadInput['contentType']) => {
        let res: Response;
        try {
          res = await options.fetch(uploadUrl, { method: 'PUT', body, headers: { 'Content-Type': contentType } });
        } catch {
          throw new ApiError('network', 'Network request failed', 0);
        }
        if (!res.ok) throw new ApiError('unknown', `Upload failed with ${res.status}`, res.status);
      },
      get: (key: string) => get<S.SignedFile>(`/files/${id(key)}`),
    },
    /** W5: the organization's playbook (every member reads it; admins change or reset it). */
    playbook: {
      get: () => get<S.OrgPlaybook>('/playbook'),
      update: (input: S.UpdatePlaybookInput, opts?: RequestOptions) => put<S.OrgPlaybook>('/playbook', input, opts),
      reset: (opts?: RequestOptions) => del<S.OrgPlaybook>('/playbook', opts),
    },
    settings: {
      get: () => get<S.Settings>('/settings'),
      update: (input: Partial<S.Settings>, opts?: RequestOptions) => patch<S.Settings>('/settings', input, opts),
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
