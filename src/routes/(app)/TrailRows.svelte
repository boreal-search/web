<!--
	A sidebar section's trail rows. Each reopens its trail; the one shown is marked. One line per
	trail: the title, cut with an ellipsis (whole title, context and date on hover), and a "shared"
	marker on trails someone else shared. Rows drag into groups (see SidebarGroups); in a group, a
	dragged trail shows a line where it will land between them.
-->
<script lang="ts">
	import { stamp } from '#lib/format.js';
	import type { SidebarTrail } from '#lib/trail-groups.js';
	import type { SidebarGroups } from './sidebar-groups.svelte.js';

	let {
		trails,
		currentId,
		href,
		board,
		onpick,
		id,
		labelledby,
		group
	}: {
		trails: readonly SidebarTrail[];
		currentId: string | null;
		href: (trailId: string) => string;
		board: SidebarGroups;
		onpick?: () => void;
		id?: string;
		labelledby?: string;
		/** The group these rows are in (drops between them); none for Recent. */
		group?: string;
	} = $props();

	/** Without grouping, rows are plain links (and drag as links do). */
	let grouping = $derived(board.shown.grouping);
	let target = $derived(board.target);
	const line = (trailId: string) =>
		target?.kind === 'row' && target.group === group && target.id === trailId
			? target.before
				? 'before'
				: 'after'
			: undefined;

	/** The row's tooltip: the whole title, then where and when (the row shows only the title). */
	const hint = (t: SidebarTrail) =>
		`${t.title}\n${t.owned ? '' : 'Shared with you · '}${t.org_name ?? 'Public'} · ${stamp(t.updated_at)}`;
</script>

<ul {id} aria-labelledby={labelledby}>
	{#each trails as t (t.id)}
		<li
			data-line={line(t.id)}
			ondragover={group ? (e) => board.overRow(group, t.id, e) : undefined}
		>
			<!-- eslint-disable svelte/no-navigation-without-resolve -- resolved, plus params -->
			<a
				href={href(t.id)}
				title={hint(t)}
				aria-current={t.id === currentId ? 'page' : undefined}
				class={{ dragging: board.drag?.kind === 'trail' && board.drag.id === t.id }}
				draggable={grouping ? 'true' : undefined}
				ondragstart={grouping
					? (e) => board.start({ kind: 'trail', id: t.id, org_id: t.org_id }, e, t.title)
					: undefined}
				ondragend={grouping ? () => board.end() : undefined}
				onclick={onpick}
			>
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
				<span class="title">{t.title}</span>
				{#if !t.owned}<span class="shared">shared<span class="sr-only"> with you</span></span>{/if}
			</a>
		</li>
	{/each}
</ul>

<style>
	ul {
		list-style: none;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1px;
		margin: 0;
		padding: 0;
	}
	li {
		position: relative;
	}
	li[data-line]::before {
		content: '';
		position: absolute;
		z-index: 1;
		inset-inline: 0;
		height: 2px;
		background: var(--color-ink);
	}
	li[data-line='before']::before {
		top: -1px;
	}
	li[data-line='after']::before {
		bottom: -1px;
	}
	li a {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 2rem;
		padding: 0.25rem 0.5rem;
		color: var(--color-ink);
		font-size: 0.875rem;
		line-height: 1.4;
		text-decoration: none;
	}
	li a:hover {
		background: var(--color-surface);
	}
	li a[aria-current='page'] {
		background: var(--color-surface);
		box-shadow: inset 2px 0 0 var(--color-ink);
		font-weight: 600;
	}
	li a.dragging {
		opacity: 0.5;
	}
	.title {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.shared {
		flex: none;
		font: 400 0.6875rem/1 var(--font-mono);
		color: var(--color-muted);
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}
</style>
