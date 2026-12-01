<!--
	The sidebar's trails: the user's groups for this context, in their order, then Recent (the
	trails not in a group, most recent first; "View all" lifts the TRAIL_LIMIT). With no groups it
	is the plain "Trails" list. Trails drag into a group or back to Recent; group headers drag to
	reorder. Menus do the same (the group menu here, "Move to group" in the trail's menu).
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { navigating, page } from '$app/state';
	import type { TrailSections } from '#lib/trail-groups.js';
	import TrailGroup from './TrailGroup.svelte';
	import TrailRows from './TrailRows.svelte';
	import { SidebarGroups } from './sidebar-groups.svelte.js';

	let {
		sections,
		onpick
	}: {
		sections: TrailSections;
		/** A trail or "View all" chosen, before it navigates. */
		onpick?: () => void;
	} = $props();

	const id = $props.id();
	const board = new SidebarGroups(() => sections);
	let recentHeading = $state<HTMLElement>();
	const searchHref = resolve('/(app)/search');
	/** Marked as soon as it's chosen, not once it has loaded. */
	let at = $derived(navigating.to ?? page);
	let currentId = $derived(
		at.route.id === '/(app)/search' ? at.url.searchParams.get('trail') : null
	);
	let shown = $derived(board.shown);
	let grouped = $derived(shown.groups.length > 0);
	const trailHref = (trail: string) =>
		`${searchHref}?${new URLSearchParams({ trail, ...(shown.all ? { all: '1' } : {}) })}`;
	let allHref = $derived(
		`${searchHref}?${new URLSearchParams({ all: '1', ...(currentId ? { trail: currentId } : {}) })}`
	);
</script>

{#if board.problem}
	<p class="notice" role="status">{board.problem}</p>
{/if}

{#each shown.groups as group (group.id)}
	<TrailGroup
		{group}
		{board}
		{currentId}
		href={trailHref}
		{onpick}
		ongone={() => recentHeading?.focus()}
	/>
{/each}

<section
	class="recent"
	class:into={board.target?.kind === 'recent'}
	aria-labelledby="{id}-heading"
	ondragover={(e) => board.overRecent(e)}
	ondragleave={(e) => board.leave(e, (t) => t.kind === 'recent')}
	ondrop={(e) => board.drop(e)}
>
	<h2 class="label" id="{id}-heading" tabindex="-1" bind:this={recentHeading}>
		{grouped ? 'Recent' : 'Trails'}
	</h2>
	{#if shown.recent.length > 0}
		<TrailRows
			labelledby="{id}-heading"
			trails={shown.recent}
			{currentId}
			href={trailHref}
			{board}
			{onpick}
		/>
	{:else}
		<p class="empty-note">
			{grouped ? 'Every trail here is in a group.' : 'No trails yet. Each search starts one.'}
		</p>
	{/if}
	{#if shown.more}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved, plus params -->
		<a class="button quiet all" href={allHref} onclick={onpick}>View all</a>
	{/if}
</section>

<style>
	.recent {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		margin: 0 -0.5rem;
		padding: 0 0.5rem 0.25rem;
	}
	.recent.into {
		background: var(--color-surface);
		outline: 1px dashed var(--color-edge);
		outline-offset: -1px;
	}
	.recent :global(ul) {
		margin: 0 -0.5rem;
	}
	.label {
		margin: 0;
		font: 400 0.75rem/1.4 var(--font-mono);
		color: var(--color-muted);
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}
	.all {
		align-self: flex-start;
		font-size: 0.875rem;
	}
	.empty-note {
		margin: 0;
		font-size: 0.875rem;
		color: var(--color-muted);
	}
	.notice {
		margin: 0;
		font-size: 0.875rem;
	}
</style>
