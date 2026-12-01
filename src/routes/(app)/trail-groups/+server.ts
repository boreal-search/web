// POST /trail-groups: change the user's sidebar groups in the current context (a `GroupOp`:
// create, rename, delete, collapse, order, file, unfile). Replies `{ error }` or 204; the
// caller then invalidates TRAILS_DEPENDENCY.
import { json } from '@sveltejs/kit';
import { getAccess } from '#lib/server/access.js';
import { canGroupTrails, runGroupOp } from '#lib/server/trail-groups.js';
import { parseGroupOp } from '#lib/trail-groups.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, locals }) => {
	const user = locals.user;
	if (!user) return json({ error: 'Sign in again to change your groups.' }, { status: 401 });
	if (!(await canGroupTrails()))
		return json({ error: 'Trail groups are not available yet.' }, { status: 403 });
	const op = parseGroupOp(await request.json().catch(() => null));
	if (!op) return json({ error: 'That change is not valid.' }, { status: 400 });
	const problem = await runGroupOp(locals.supabase, user.id, (await getAccess()).context, op);
	if (problem) return json({ error: problem }, { status: 400 });
	return new Response(null, { status: 204 });
};
