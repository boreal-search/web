<!--
	Each distinct notice of some data sources, once: under an answer (the sources it cites) and in
	the picker (the sources under a heading, or a flat list).
-->
<script lang="ts">
	import SourceNotice from '#lib/components/SourceNotice.svelte';

	let { notices }: { notices: readonly string[] } = $props();
</script>

{#if notices.length > 0}
	<aside class="notices" aria-label="Source notices">
		{#each notices as text (text)}<SourceNotice {text} />{/each}
	</aside>
{/if}

<style>
	.notices {
		display: grid;
		gap: 0.375rem;
		margin: 0.75rem 0;
	}
</style>
