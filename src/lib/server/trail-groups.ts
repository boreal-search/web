// The sidebar's sections and the changes to them (supabase/migrations/*_trail_groups.sql), as the
// user's session: RLS keeps groups and placements to their owner and refuses filing a trail the
// user can't read or that belongs to another context.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '#lib/supabase/types.js';
import type { GroupOp, SidebarTrail, TrailSections } from '#lib/trail-groups.js';
import type { SearchContext } from './access.js';
import { isPlatformAdmin } from './auth.js';

/** Trail groups are internal for now: platform admins only. Everyone else sees the plain list. */
export const canGroupTrails = isPlatformAdmin;

type Db = SupabaseClient<Database>;

const TRAIL_COLUMNS = 'id, title, org_id, user_id, updated_at, orgs(name)';

interface TrailRow {
	id: string;
	title: string;
	org_id: string | null;
	user_id: string;
	updated_at: string;
	orgs: { name: string } | null;
}

const sidebarTrail = (t: TrailRow, userId: string): SidebarTrail => ({
	id: t.id,
	title: t.title,
	org_id: t.org_id,
	org_name: t.orgs?.name ?? null,
	updated_at: t.updated_at,
	owned: t.user_id === userId
});

const contextOrg = (c: SearchContext) => (c.kind === 'org' ? c.org.id : null);

/**
 * The sidebar for `context`: its groups (each trail reached through RLS on trails, so a stale
 * placement never shows a title) and Recent, the unplaced trails readable to the user, in
 * `listed` (every context when null), at most `limit` (all when null). Without `grouping`, no
 * groups and every trail in Recent: the plain list.
 */
export async function listSidebar(
	db: Db,
	userId: string,
	context: SearchContext,
	listed: SearchContext | null,
	limit: number | null,
	grouping: boolean
): Promise<TrailSections> {
	const org = contextOrg(context);
	let groups = db
		.from('trail_groups')
		.select(`id, name, collapsed, trail_placements(position, trails(${TRAIL_COLUMNS}))`)
		.order('position')
		.order('created_at');
	groups = org ? groups.eq('org_id', org) : groups.is('org_id', null);
	// trail_placements here are the user's own (RLS): an anti-join leaves the unplaced. A
	// placement's group is always in its trail's context, so only trails of this context can be
	// in a group shown here; with every context listed, other contexts' trails stay in Recent.
	let recent = db.from('trails').select(`${TRAIL_COLUMNS}, trail_placements(trail_id)`);
	if (grouping)
		recent = recent.or(
			org
				? `trail_placements.is.null,org_id.is.null,org_id.neq.${org}`
				: 'trail_placements.is.null,org_id.not.is.null'
		);
	recent = recent.order('updated_at', { ascending: false }).order('id');
	if (listed?.kind === 'org') recent = recent.eq('org_id', listed.org.id);
	else if (listed?.kind === 'public') recent = recent.is('org_id', null);
	// One past the limit says whether there are more.
	const [g, r] = await Promise.all([
		grouping ? groups : { data: [], error: null },
		limit === null ? recent : recent.limit(limit + 1)
	]);
	if (g.error) throw g.error;
	if (r.error) throw r.error;
	const more = limit !== null && r.data.length > limit;
	return {
		grouping,
		org_id: org,
		groups: g.data.map((group) => ({
			id: group.id,
			name: group.name,
			collapsed: group.collapsed,
			trails: group.trail_placements
				.sort((a, b) => a.position - b.position)
				.flatMap((p) => (p.trails ? [sidebarTrail(p.trails, userId)] : []))
		})),
		recent: (more ? r.data.slice(0, limit) : r.data).map((t) => sidebarTrail(t, userId)),
		all: limit === null,
		more
	};
}

const MESSAGES: Record<string, string> = {
	'23505': 'You already have a group with that name here.',
	'23514': 'You have the most groups this context allows (50).',
	'42501': 'That trail cannot go in that group.'
};

function failed(e: { code: string; message: string } | null): string | null {
	if (!e) return null;
	if (MESSAGES[e.code]) return MESSAGES[e.code];
	console.error('trail groups:', e.code, e.message);
	return 'That change was not saved. Try again in a minute.';
}

/**
 * Apply `op` to the user's groups in `context`. Returns a message for the user, or null when
 * done. Every op is safe to repeat.
 */
export async function runGroupOp(
	db: Db,
	userId: string,
	context: SearchContext,
	op: GroupOp
): Promise<string | null> {
	const file = (trail_id: string, group_id: string) =>
		db
			.from('trail_placements')
			.upsert({ user_id: userId, trail_id, group_id }, { onConflict: 'user_id,trail_id' });
	switch (op.op) {
		case 'create': {
			const { data, error } = await db
				.from('trail_groups')
				.insert({ org_id: contextOrg(context), name: op.name })
				.select('id')
				.single();
			if (error)
				return error.code === '42501'
					? 'You can only make groups in your own contexts.'
					: failed(error);
			if (!op.trail_id) return null;
			// Filing failed: take the new group back, so trying again isn't refused as a taken name.
			const problem = failed((await file(op.trail_id, data.id)).error);
			if (problem) await db.from('trail_groups').delete().eq('id', data.id);
			return problem;
		}
		case 'rename':
			return failed(
				(await db.from('trail_groups').update({ name: op.name }).eq('id', op.group_id)).error
			);
		case 'collapse':
			return failed(
				(await db.from('trail_groups').update({ collapsed: op.collapsed }).eq('id', op.group_id))
					.error
			);
		case 'delete':
			return failed((await db.from('trail_groups').delete().eq('id', op.group_id)).error);
		case 'order':
			return failed(
				(await db.rpc('reorder_trail_groups', { org: contextOrg(context), ids: op.ids })).error
			);
		case 'file': {
			// Upserted first in the group (or kept in place there), then put where it was dropped.
			const problem = failed((await file(op.trail_id, op.group_id)).error);
			if (problem || !op.ids) return problem;
			return failed(
				(await db.rpc('reorder_group_trails', { grp: op.group_id, ids: op.ids })).error
			);
		}
		case 'unfile':
			return failed(
				(
					await db
						.from('trail_placements')
						.delete()
						.eq('user_id', userId)
						.eq('trail_id', op.trail_id)
				).error
			);
	}
}
