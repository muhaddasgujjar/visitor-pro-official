/** The Redis channel the worker publishes live events on and every API process listens to. */
export const EVENTS_CHANNEL = 'vp:events';

/** Contract section 13: what the WebSocket pushes. */
export const LIVE_EVENTS = ['onsite.count', 'request.new', 'alert.new'] as const;
export type LiveEventType = (typeof LIVE_EVENTS)[number];

/** audience: the action a member's role must allow to get it (null: every member). */
export type LiveEvent = { orgId: string; type: string; data: Record<string, unknown>; audience?: unknown };
