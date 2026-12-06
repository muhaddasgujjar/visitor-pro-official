/**
 * Drizzle table definitions for typed queries. The schema itself (tables, row-level security,
 * grants, functions) is created by the SQL migrations in db/migrations; keep the two in step.
 * Tables of later milestones are added here when their module is built.
 */
import { boolean, integer, pgTable, primaryKey, smallint, text, timestamp, uuid } from 'drizzle-orm/pg-core';

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  username: text('username').notNull(),
  email: text('email').notNull(),
  phone: text('phone'),
  name: text('name').notNull(),
  title: text('title'),
  avatarUrl: text('avatar_url'),
  avatarPreset: smallint('avatar_preset'),
  /** Insert only: the app role cannot read it back (column grants). */
  passwordHash: text('password_hash').notNull(),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

export const organizations = pgTable('organizations', {
  id: uuid('id').primaryKey(),
  name: text('name').notNull(),
  code: text('code').notNull(),
  type: text('type').notNull(),
  size: text('size').notNull(),
  photoPolicy: text('photo_policy').notNull(),
  retentionDays: integer('retention_days').notNull(),
  capacity: integer('capacity'),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export const sites = pgTable('sites', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  name: text('name').notNull(),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export const memberships = pgTable(
  'memberships',
  {
    orgId: uuid('org_id').notNull(),
    userId: uuid('user_id').notNull(),
    role: text('role').notNull(),
    siteId: uuid('site_id'),
    active: boolean('active').notNull().default(true),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.userId] })],
);

export const joinRequests = pgTable('join_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  userId: uuid('user_id').notNull(),
  status: text('status').notNull().default('pending'),
  createdAt: ts('created_at').notNull().defaultNow(),
  decidedAt: ts('decided_at'),
  decidedBy: uuid('decided_by'),
});

export const orgSettings = pgTable('org_settings', {
  orgId: uuid('org_id').primaryKey(),
  requireIdScan: boolean('require_id_scan').notNull(),
  requirePhoto: boolean('require_photo').notNull(),
  hostApproval: boolean('host_approval').notNull(),
  consent: boolean('consent').notNull(),
  overstayAlerts: boolean('overstay_alerts').notNull(),
  watchlistScreening: boolean('watchlist_screening').notNull(),
  endOfDay: text('end_of_day').notNull(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

export const auditLog = pgTable('audit_log', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  actorId: uuid('actor_id').notNull(),
  action: text('action').notNull(),
  type: text('type').notNull(),
  targetType: text('target_type').notNull(),
  targetId: text('target_id').notNull(),
  summary: text('summary').notNull(),
  at: ts('at').notNull().defaultNow(),
});
