<!--
	The trail menu's "Move to group" items: the user's groups in this context (the current one
	checked), "New group…", and "Remove from group" when it is in one. Item styles come from the
	menu around it.
-->
<script lang="ts">
	import type { GroupOp, TrailGroup } from '#lib/trail-groups.js';

	let {
		groups,
		trailId,
		current,
		pick,
		onfile,
		onnew
	}: {
		groups: readonly TrailGroup[];
		trailId: string;
		/** The group it sits in; null: Recent. */
		current: string | null;
		/** The menu's item wrapper: closes the menu, then runs. */
		pick: (run: () => void) => () => void;
		onfile: (op: GroupOp) => void;
		onnew: () => void;
	} = $props();

	const id = $props.id();
</script>

<hr />
<p class="sub" id="{id}-label">Move to group</p>
<div role="group" aria-labelledby="{id}-label">
	{#each groups as g (g.id)}
		<button
			type="button"
			role="menuitemradio"
			tabindex="-1"
			aria-checked={g.id === current}
			onclick={pick(() => onfile({ op: 'file', trail_id: trailId, group_id: g.id }))}
		>
			{g.name}
		</button>
	{/each}
</div>
<button type="button" role="menuitem" tabindex="-1" onclick={pick(onnew)}>New group…</button>
{#if current}
	<button
		type="button"
		role="menuitem"
		tabindex="-1"
		onclick={pick(() => onfile({ op: 'unfile', trail_id: trailId }))}
	>
		Remove from group
	</button>
{/if}

<style>
	hr {
		margin: 0.25rem 0;
		border: 0;
		border-top: 1px solid var(--color-rule);
	}
	.sub {
		margin: 0;
		padding: 0.25rem 0.875rem 0.125rem;
		font: 400 0.6875rem/1.4 var(--font-mono);
		color: var(--color-muted);
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}
	[role='group'] {
		display: contents;
	}
	[role='menuitemradio'][aria-checked='true'] {
		gap: 1rem;
		font-weight: 600;
	}
	[role='menuitemradio'][aria-checked='true']::after {
		content: 'current';
		margin-left: auto;
		font: 400 0.75rem/1.2 var(--font-mono);
		color: var(--color-muted);
	}
</style>
