<!--
	One data source in the picker: its tick, name and page count.
-->
<script lang="ts">
	import type { SvelteSet } from 'svelte/reactivity';
	import { count } from '#lib/format.js';
	import type { PickerDataSource } from '#lib/picker.js';

	let {
		ds,
		unpicked
	}: {
		ds: PickerDataSource;
		/** Unticked data source ids. */
		unpicked: SvelteSet<string>;
	} = $props();
</script>

<li>
	<label class="check">
		<input
			type="checkbox"
			checked={!unpicked.has(ds.id)}
			onchange={(e) => (e.currentTarget.checked ? unpicked.delete(ds.id) : unpicked.add(ds.id))}
		/>
		<span class="name">{ds.name}</span>
		{#if ds.pages !== null}<span class="pages">{count(ds.pages)} p.</span>{/if}
	</label>
</li>

<style>
	.check {
		display: flex;
		align-items: baseline;
		gap: 0.5rem;
	}
	.name {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.pages {
		white-space: nowrap;
		font: 400 0.8125rem/1 var(--font-mono);
		color: var(--color-muted);
		font-variant-numeric: tabular-nums;
	}
</style>
