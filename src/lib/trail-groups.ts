// Trail groups (docs/trail-groups.md): the sidebar's sections. Your groups, in your order, each
// listing its trails in your order, then Recent: the trails you haven't placed, newest first. Shared by the
// layout load, POST /trail-groups, the sidebar (drag and menus) and the trail menu.
import { resolve } from '$app/paths';
import { createContext } from 'svelte';

export const GROUP_NAME_MAX = 80;
/** The name "New group…" suggests while you have none. */
export const SUGGESTED_GROUP = 'starred';
/** Trails Recent lists before "View all". Grouped trails are always listed in full. */
export const TRAIL_LIMIT = 20;

export interface SidebarTrail {
	id: string;
	title: string;
	org_id: string | null;
	/** The org's name; null for the Public context. */
	org_name: string | null;
	updated_at: string;
	/** false: shared with the user by someone else. */
	owned: boolean;
}

export interface TrailGroup {
	id: string;
	name: string;
	collapsed: boolean;
	/** In the user's order: a newly filed trail first. */
	trails: SidebarTrail[];
}

export interface TrailSections {
	/** The user may group trails (internal for now). Without it: no groups, no drag, no menus. */
	grouping: boolean;
	/** The context the groups belong to (null = Public): only its trails can be filed. */
	org_id: string | null;
	groups: TrailGroup[];
	/** Unplaced trails, newest first; the first TRAIL_LIMIT unless `all`. */
	recent: SidebarTrail[];
	all: boolean;
	/** Recent left some out. */
	more: boolean;
}

export type GroupOp =
	| { op: 'create'; name: string; trail_id: string | null }
	| { op: 'rename'; group_id: string; name: string }
	| { op: 'delete'; group_id: string }
	| { op: 'collapse'; group_id: string; collapsed: boolean }
	| { op: 'order'; ids: string[] }
	/**
	 * File (or move) a trail into a group: first in it, or where `ids` (the group's trail order
	 * afterwards, this trail included) puts it. Within its own group, `ids` reorders.
	 */
	| { op: 'file'; trail_id: string; group_id: string; ids: string[] | null }
	| { op: 'unfile'; trail_id: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

const ids = (v: unknown): v is string[] => Array.isArray(v) && v.length <= 1000 && v.every(uuid);

/** A group name as stored: one line, trimmed, lowercase, within the limit; null when empty. */
export function groupName(v: unknown): string | null {
	if (typeof v !== 'string') return null;
	const name = v.replace(/\s+/g, ' ').trim().toLowerCase().slice(0, GROUP_NAME_MAX).trim();
	return name || null;
}

/** POST /trail-groups's body, or null when it isn't a valid op. */
export function parseGroupOp(body: unknown): GroupOp | null {
	if (typeof body !== 'object' || body === null) return null;
	const b = body as Record<string, unknown>;
	switch (b.op) {
		case 'create': {
			const name = groupName(b.name);
			const trail_id = b.trail_id ?? null;
			if (!name || (trail_id !== null && !uuid(trail_id))) return null;
			return { op: 'create', name, trail_id };
		}
		case 'rename': {
			const name = groupName(b.name);
			return name && uuid(b.group_id) ? { op: 'rename', group_id: b.group_id, name } : null;
		}
		case 'delete':
			return uuid(b.group_id) ? { op: 'delete', group_id: b.group_id } : null;
		case 'collapse':
			return uuid(b.group_id) && typeof b.collapsed === 'boolean'
				? { op: 'collapse', group_id: b.group_id, collapsed: b.collapsed }
				: null;
		case 'order':
			return ids(b.ids) && b.ids.length <= 50 ? { op: 'order', ids: b.ids } : null;
		case 'file': {
			const order = b.ids ?? null;
			return uuid(b.trail_id) && uuid(b.group_id) && (order === null || ids(order))
				? { op: 'file', trail_id: b.trail_id, group_id: b.group_id, ids: order }
				: null;
		}
		case 'unfile':
			return uuid(b.trail_id) ? { op: 'unfile', trail_id: b.trail_id } : null;
		default:
			return null;
	}
}

/** Items in the order of `ids`; those not listed keep their order after the listed ones. */
function inOrder<T extends { id: string }>(items: readonly T[], ids: readonly string[]): T[] {
	const at = (id: string) => {
		const i = ids.indexOf(id);
		return i === -1 ? ids.length : i;
	};
	return [...items].sort((a, b) => at(a.id) - at(b.id));
}

const newestFirst = (a: SidebarTrail, b: SidebarTrail) =>
	b.updated_at.localeCompare(a.updated_at) || a.id.localeCompare(b.id);

/** The group a trail sits in, or null (Recent). */
export const groupOf = (s: TrailSections, trailId: string) =>
	s.groups.find((g) => g.trails.some((t) => t.id === trailId)) ?? null;

/**
 * The sections as they will be once `op` lands, for showing a drag or menu choice at once.
 * `create` waits for the server (it needs the new id).
 */
export function applyGroupOp(s: TrailSections, op: GroupOp): TrailSections {
	const trail = (id: string) =>
		[...s.groups.flatMap((g) => g.trails), ...s.recent].find((t) => t.id === id);
	const without = (id: string) => ({
		groups: s.groups.map((g) => ({ ...g, trails: g.trails.filter((t) => t.id !== id) })),
		recent: s.recent.filter((t) => t.id !== id)
	});
	switch (op.op) {
		case 'create':
			return s;
		case 'rename':
			return {
				...s,
				groups: s.groups.map((g) => (g.id === op.group_id ? { ...g, name: op.name } : g))
			};
		case 'collapse':
			return {
				...s,
				groups: s.groups.map((g) => (g.id === op.group_id ? { ...g, collapsed: op.collapsed } : g))
			};
		case 'delete': {
			const gone = s.groups.find((g) => g.id === op.group_id);
			if (!gone) return s;
			return {
				...s,
				groups: s.groups.filter((g) => g !== gone),
				recent: [...s.recent, ...gone.trails].sort(newestFirst)
			};
		}
		case 'order':
			return { ...s, groups: inOrder(s.groups, op.ids) };
		case 'file': {
			const t = trail(op.trail_id);
			if (!t || !s.groups.some((g) => g.id === op.group_id)) return s;
			const rest = without(t.id);
			const put = (trails: SidebarTrail[]) =>
				op.ids ? inOrder([t, ...trails], op.ids) : [t, ...trails];
			return {
				...s,
				recent: rest.recent,
				groups: rest.groups.map((g) => (g.id === op.group_id ? { ...g, trails: put(g.trails) } : g))
			};
		}
		case 'unfile': {
			const t = trail(op.trail_id);
			if (!t || !groupOf(s, t.id)) return s;
			const rest = without(t.id);
			return { ...s, ...rest, recent: [...rest.recent, t].sort(newestFirst) };
		}
	}
}

/** Ids with `id` moved `by` places (Move up: -1), or null when it can't move. */
export function shifted(ids: readonly string[], id: string, by: number): string[] | null {
	const from = ids.indexOf(id);
	const to = from + by;
	if (from === -1 || to < 0 || to >= ids.length) return null;
	const next = ids.filter((x) => x !== id);
	next.splice(to, 0, id);
	return next;
}

/**
 * Ids with `id` dropped before (or after) `target`, `id` coming from this list or from elsewhere;
 * null when nothing changes.
 */
export function dropped(
	ids: readonly string[],
	id: string,
	target: string,
	before: boolean
): string[] | null {
	if (id === target || !ids.includes(target)) return null;
	const next = ids.filter((x) => x !== id);
	next.splice(next.indexOf(target) + (before ? 0 : 1), 0, id);
	return next.length === ids.length && next.every((x, i) => x === ids[i]) ? null : next;
}

/** The app shell's sections, for the trail menu's "Move to group" (set by the (app) layout). */
export const [sidebarSections, setSidebarSections] = createContext<() => TrailSections>();

/** Send an op as the user. Returns a message for the user, or null when done. */
export async function sendGroupOp(op: GroupOp): Promise<string | null> {
	try {
		const res = await fetch(resolve('/(app)/trail-groups'), {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(op)
		});
		if (res.ok) return null;
		const body: unknown = await res.json().catch(() => null);
		const error = (body as { error?: unknown } | null)?.error;
		return typeof error === 'string' ? error : 'That change was not saved.';
	} catch {
		return 'That change was not saved. Check your connection.';
	}
}
