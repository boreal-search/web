<!--
	One engine heading in the picker ("Federal environmental law"): a checkbox that ticks every data
	source under it (mixed when some are), and the heading itself, which shows or hides them and
	their notices (each distinct one once). Starts collapsed, marked "Notice" when its sources have
	one; the count says how many are ticked.
-->
<script lang="ts">
	import type { SvelteSet } from 'svelte/reactivity';
	import { distinctNotices } from '#lib/notice.js';
	import { ticked, type PickerGroup } from '#lib/picker.js';
	import PickerItem from './PickerItem.svelte';
	import SourceNotices from './SourceNotices.svelte';

	let {
		heading,
		unpicked,
		notices
	}: {
		heading: PickerGroup;
		/** Unticked data source ids. */
		unpicked: SvelteSet<string>;
		/** Data source id → its notice. */
		notices: ReadonlyMap<string, string>;
	} = $props();

	let open = $state(false);
	const listId = $props.id();
	let ids = $derived(heading.dataSources.map((ds) => ds.id));
	let tick = $derived(ticked(ids, unpicked));
	let shared = $derived(distinctNotices(ids, notices));

	function tickAll(checked: boolean) {
		for (const id of ids) {
			if (checked) unpicked.delete(id);
			else unpicked.add(id);
		}
	}
</script>

<li>
	<div class="head">
		<label class="tick">
			<input
				type="checkbox"
				checked={tick.state === 'all'}
				indeterminate={tick.state === 'some'}
				onchange={(e) => tickAll(e.currentTarget.checked)}
			/>
			<span class="sr-only">All of {heading.label}</span>
		</label>
		<button
			type="button"
			class="disclose"
			aria-expanded={open}
			aria-controls={listId}
			onclick={() => (open = !open)}
		>
			<span class="caret" aria-hidden="true">▸</span>
			<span class="label">{heading.label}</span>
			{#if !open && shared.length > 0}<span class="marker">Notice</span>{/if}
			<span class="count">{tick.on}/{ids.length}<span class="sr-only"> ticked</span></span>
		</button>
	</div>
	<div id={listId} class="body" hidden={!open}>
		<ul>
			{#each heading.dataSources as ds (ds.id)}
				<PickerItem {ds} {unpicked} />
			{/each}
		</ul>
		<SourceNotices notices={shared} />
	</div>
</li>

<style>
	.head {
		display: flex;
		align-items: center;
		gap: 0.125rem;
	}
	/* A comfortable hit area around the box, without moving it off the column. */
	.tick {
		display: flex;
		flex: none;
		margin-left: -0.5rem;
		padding: 0.5rem;
		cursor: pointer;
	}
	.disclose {
		flex: 1;
		justify-content: flex-start;
		gap: 0.375rem;
		min-width: 0;
		min-height: 2.25rem;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		white-space: normal;
	}
	.caret {
		flex: none;
		width: 1ch;
		color: var(--color-muted);
	}
	.disclose[aria-expanded='true'] .caret {
		rotate: 90deg;
	}
	.label {
		flex: 1;
		min-width: 0;
		font-weight: 500;
		overflow-wrap: anywhere;
	}
	.marker,
	.count {
		white-space: nowrap;
		font: 400 0.8125rem/1 var(--font-mono);
		color: var(--color-muted);
		font-variant-numeric: tabular-nums;
	}
	.body {
		padding: 0 0 0.25rem 1.625rem;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
