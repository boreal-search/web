// The sidebar's groups as shown: the loaded sections with any changes still on their way applied
// (a drag or a menu choice shows at once), and the drag in progress. Menus and drag both go
// through `run`, so they are the same actions.
import { invalidate } from '$app/navigation';
import { TRAILS_DEPENDENCY } from '#lib/components/search/layout-prefs.js';
import {
	applyGroupOp,
	dropped,
	groupOf,
	sendGroupOp,
	type GroupOp,
	type TrailSections
} from '#lib/trail-groups.js';

export type Drag =
	{ kind: 'trail'; id: string; org_id: string | null } | { kind: 'group'; id: string };

/** Where the drag would land: into a group, back to Recent, or a line before/after a group. */
export type Target =
	| { kind: 'group'; id: string }
	| { kind: 'recent' }
	| { kind: 'line'; id: string; before: boolean };

/** How long a dragged trail hovers on a collapsed group before it springs open. */
const SPRING_MS = 600;

export class SidebarGroups {
	#loaded: () => TrailSections;
	#pending = $state.raw<GroupOp[]>([]);
	/** The last change that failed, for the user. */
	problem = $state<string | null>(null);
	drag = $state<Drag | null>(null);
	target = $state<Target | null>(null);
	/** Collapsed groups held open while a trail is dragged over them. */
	sprung = $state<string[]>([]);
	#spring: ReturnType<typeof setTimeout> | undefined;

	shown = $derived.by(() => this.#pending.reduce(applyGroupOp, this.#loaded()));

	constructor(loaded: () => TrailSections) {
		this.#loaded = loaded;
	}

	async run(op: GroupOp) {
		this.problem = null;
		this.#pending = [...this.#pending, op];
		const problem = await sendGroupOp(op);
		await invalidate(TRAILS_DEPENDENCY);
		this.#pending = this.#pending.filter((p) => p !== op);
		if (problem) this.problem = problem;
	}

	isOpen = (group: { id: string; collapsed: boolean }) =>
		!group.collapsed || this.sprung.includes(group.id);

	/** Where the current drag may land over this group, given the pointer's height in it. */
	#over(groupId: string, e: DragEvent): Target | null {
		const d = this.drag;
		if (d?.kind === 'trail')
			return d.org_id === this.shown.org_id && groupOf(this.shown, d.id)?.id !== groupId
				? { kind: 'group', id: groupId }
				: null;
		if (d?.kind === 'group' && d.id !== groupId) {
			const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
			return { kind: 'line', id: groupId, before: e.clientY < box.top + box.height / 2 };
		}
		return null;
	}

	start(drag: Drag, e: DragEvent, label: string) {
		this.drag = drag;
		if (!e.dataTransfer) return;
		e.dataTransfer.effectAllowed = 'move';
		e.dataTransfer.setData('text/plain', label);
	}

	/** The drag ended: dropped, or cancelled with Escape or outside the sidebar. */
	end() {
		clearTimeout(this.#spring);
		this.drag = null;
		this.target = null;
		this.sprung = [];
	}

	overGroup(groupId: string, e: DragEvent) {
		const target = this.#over(groupId, e);
		if (!target) return;
		e.preventDefault();
		if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
		this.target = target;
	}

	overRecent(e: DragEvent) {
		const d = this.drag;
		if (d?.kind !== 'trail' || !groupOf(this.shown, d.id)) return;
		e.preventDefault();
		if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
		this.target = { kind: 'recent' };
	}

	/** Left a section (not just moved onto one of its children). */
	leave(e: DragEvent, is: (t: Target) => boolean) {
		const to = e.relatedTarget;
		if (to instanceof Node && (e.currentTarget as Node).contains(to)) return;
		if (this.target && is(this.target)) this.target = null;
		clearTimeout(this.#spring);
	}

	/** A dragged trail resting on a collapsed group's header opens it after a moment. */
	hover(group: { id: string; collapsed: boolean }) {
		if (this.drag?.kind !== 'trail' || this.isOpen(group)) return;
		clearTimeout(this.#spring);
		this.#spring = setTimeout(() => this.sprung.push(group.id), SPRING_MS);
	}

	drop(e: DragEvent) {
		e.preventDefault();
		const { drag, target } = this;
		this.end();
		if (!drag || !target) return;
		if (drag.kind === 'trail' && target.kind === 'group')
			void this.run({ op: 'file', trail_id: drag.id, group_id: target.id });
		else if (drag.kind === 'trail' && target.kind === 'recent')
			void this.run({ op: 'unfile', trail_id: drag.id });
		else if (drag.kind === 'group' && target.kind === 'line') {
			const ids = dropped(
				this.shown.groups.map((g) => g.id),
				drag.id,
				target.id,
				target.before
			);
			if (ids) void this.run({ op: 'order', ids });
		}
	}
}
