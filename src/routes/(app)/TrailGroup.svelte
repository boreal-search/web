<!--
	One of the user's trail groups in the sidebar: a header that collapses it (a collapsed one shows
	its count), its menu, then its trails in the user's order. A trail dropped on the header goes
	first; dropped among the rows, it lands at the line shown. The header drags to reorder groups,
	with a line where it will land. Rename happens in place: Enter saves, Escape cancels.
-->
<script lang="ts">
	import { tick } from 'svelte';
	import { groupName, shifted, type TrailGroup } from '#lib/trail-groups.js';
	import GroupMenu from './GroupMenu.svelte';
	import TrailRows from './TrailRows.svelte';
	import { targetGroup, type SidebarGroups } from './sidebar-groups.svelte.js';

	let {
		group,
		board,
		currentId,
		href,
		onpick,
		ongone
	}: {
		group: TrailGroup;
		board: SidebarGroups;
		currentId: string | null;
		href: (trailId: string) => string;
		onpick?: () => void;
		/** After the group is deleted: focus somewhere that stays. */
		ongone: () => void;
	} = $props();

	const id = $props.id();
	let open = $derived(board.isOpen(group));
	let renaming = $state(false);
	let input = $state<HTMLInputElement>();
	let toggle = $state<HTMLButtonElement>();
	let ids = $derived(board.shown.groups.map((g) => g.id));
	let target = $derived(board.target);
	let into = $derived(target?.kind === 'group' && target.id === group.id);
	let line = $derived(
		target?.kind === 'line' && target.id === group.id ? (target.before ? 'before' : 'after') : null
	);

	async function rename() {
		renaming = true;
		await tick();
		input?.select();
	}

	async function finish(save: boolean) {
		if (!renaming) return;
		renaming = false;
		const name = groupName(input?.value);
		if (save && name && name !== group.name)
			void board.run({ op: 'rename', group_id: group.id, name });
		await tick();
		toggle?.focus();
	}

	const move = (by: number) => {
		const next = shifted(ids, group.id, by);
		return next ? () => board.run({ op: 'order', ids: next }) : undefined;
	};
</script>

<section
	class="group"
	class:into
	data-line={line}
	aria-labelledby="{id}-name"
	ondragover={(e) => board.overGroup(group.id, e)}
	ondragleave={(e) => board.leave(e, (t) => targetGroup(t) === group.id)}
	ondrop={(e) => board.drop(e)}
>
	<h2
		class="head"
		draggable={!renaming}
		ondragstart={(e) => board.start({ kind: 'group', id: group.id }, e, group.name)}
		ondragend={() => board.end()}
		ondragenter={() => board.hover(group)}
	>
		{#if renaming}
			<form
				class="rename"
				onsubmit={(e) => {
					e.preventDefault();
					finish(true);
				}}
			>
				<label for="{id}-input" class="sr-only">Group name</label>
				<input
					id="{id}-input"
					bind:this={input}
					value={group.name}
					maxlength="80"
					required
					onkeydown={(e) => {
						if (e.key === 'Escape') {
							e.preventDefault();
							finish(false);
						}
					}}
					onblur={() => finish(true)}
				/>
			</form>
		{:else}
			<button
				type="button"
				class="quiet toggle"
				bind:this={toggle}
				aria-expanded={open}
				aria-controls="{id}-rows"
				onclick={() => board.run({ op: 'collapse', group_id: group.id, collapsed: open })}
			>
				<span class="twisty" aria-hidden="true">{open ? '▾' : '▸'}</span>
				<span class="name" id="{id}-name">{group.name}</span>
				{#if !open}
					<span class="count">{group.trails.length}<span class="sr-only"> trails</span></span>
				{/if}
			</button>
			<GroupMenu
				name={group.name}
				onrename={rename}
				onup={move(-1)}
				ondown={move(1)}
				ondelete={async () => {
					void board.run({ op: 'delete', group_id: group.id });
					await tick();
					ongone();
				}}
			/>
		{/if}
	</h2>
	{#if open}
		{#if group.trails.length > 0}
			<TrailRows
				id="{id}-rows"
				labelledby="{id}-name"
				trails={group.trails}
				{currentId}
				{href}
				{board}
				{onpick}
				group={group.id}
			/>
		{:else}
			<p class="empty-note" id="{id}-rows">Drag a trail here, or use its menu.</p>
		{/if}
	{/if}
</section>

<style>
	.group {
		position: relative;
		display: grid;
		gap: 1px;
		margin: 0 -0.5rem;
		padding-bottom: 0.25rem;
	}
	.group.into {
		background: var(--color-surface);
		outline: 1px dashed var(--color-edge);
		outline-offset: -1px;
	}
	.group[data-line]::before {
		content: '';
		position: absolute;
		inset-inline: 0;
		z-index: 1;
		height: 2px;
		background: var(--color-ink);
	}
	.group[data-line='before']::before {
		top: 0;
	}
	.group[data-line='after']::before {
		bottom: 0;
	}
	.head {
		display: flex;
		align-items: center;
		margin: 0;
		font: inherit;
	}
	.toggle {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		justify-content: flex-start;
		gap: 0.375rem;
		min-height: 2rem;
		padding: 0 0.5rem;
		font: 400 0.75rem/1.4 var(--font-mono);
		color: var(--color-muted);
		text-transform: uppercase;
		letter-spacing: 0.04em;
		text-decoration: none;
	}
	.toggle:hover {
		color: var(--color-ink);
	}
	.twisty {
		flex: none;
		width: 0.75rem;
	}
	.name {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.count {
		margin-left: auto;
		letter-spacing: 0;
	}
	.rename {
		flex: 1;
		padding: 0.125rem 0.5rem;
	}
	.rename input {
		width: 100%;
		min-height: 2rem;
		font-size: 0.875rem;
	}
	.empty-note {
		margin: 0;
		padding: 0.25rem 0.5rem 0.25rem 1.625rem;
		font-size: 0.8125rem;
		color: var(--color-muted);
	}
	@media (max-width: 47.5rem) {
		.toggle {
			min-height: 2.75rem;
		}
	}
</style>
