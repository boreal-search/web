<!--
	A group header's "⋯" menu: Rename, Move up, Move down, Delete group (its trails return to
	Recent, so no confirm step). A popover beside its button, so the sidebar's scroll doesn't clip
	it; Escape and outside clicks close it, arrow keys move between items.
-->
<script lang="ts">
	import { tick } from 'svelte';
	import { focusFirst, moveInMenu } from '#lib/menu.js';
	import { beside } from '#lib/popover.js';

	let {
		name,
		onrename,
		onup,
		ondown,
		ondelete
	}: {
		name: string;
		onrename: () => void;
		/** Absent when the group can't move that way. */
		onup?: () => void;
		ondown?: () => void;
		ondelete: () => void;
	} = $props();

	const id = $props.id();
	let button = $state<HTMLButtonElement>();
	let menu = $state<HTMLElement>();
	let at = $state({ top: 'auto', bottom: 'auto', left: 'auto', right: 'auto' });

	function toggled(e: ToggleEvent) {
		if (e.newState !== 'open' || !button) return;
		at = beside(button.getBoundingClientRect(), { width: innerWidth, height: innerHeight });
		focusFirst(menu);
	}

	/**
	 * Pick an item: close, give focus back to the button, then act (which may move focus). A move
	 * re-renders the group elsewhere in the list, so the button takes focus again afterwards.
	 */
	const pick =
		(run: () => void, refocus = false) =>
		async () => {
			menu?.hidePopover();
			button?.focus();
			run();
			if (!refocus) return;
			await tick();
			button?.focus();
		};
</script>

<button
	type="button"
	class="quiet more"
	bind:this={button}
	popovertarget="{id}-menu"
	aria-haspopup="menu"
	title="Group actions"
>
	<span aria-hidden="true">⋯</span><span class="sr-only">Actions for group {name}</span>
</button>

<div
	id="{id}-menu"
	class="menu"
	role="menu"
	tabindex="-1"
	aria-label="Actions for group {name}"
	popover="auto"
	bind:this={menu}
	ontoggle={toggled}
	onkeydown={(e) => {
		if (moveInMenu(menu, e.key)) e.preventDefault();
		else if (e.key === 'Tab') menu?.hidePopover();
	}}
	style:top={at.top}
	style:bottom={at.bottom}
	style:left={at.left}
	style:right={at.right}
>
	<button type="button" role="menuitem" tabindex="-1" onclick={pick(onrename)}>Rename</button>
	{#if onup}
		<button type="button" role="menuitem" tabindex="-1" onclick={pick(onup, true)}>Move up</button>
	{/if}
	{#if ondown}
		<button type="button" role="menuitem" tabindex="-1" onclick={pick(ondown, true)}
			>Move down</button
		>
	{/if}
	<hr />
	<button type="button" role="menuitem" tabindex="-1" onclick={pick(ondelete)}>
		Delete group <span class="hint">trails go to Recent</span>
	</button>
</div>

<style>
	.more {
		flex: none;
		width: 2rem;
		min-height: 2rem;
		padding: 0;
		font-size: 1.125rem;
		line-height: 1;
		text-decoration: none;
		color: var(--color-muted);
	}
	.more:hover,
	.more:focus-visible {
		color: var(--color-ink);
	}
	.menu {
		position: fixed;
		inset: unset;
		box-sizing: border-box;
		width: max-content;
		min-width: 12rem;
		max-width: calc(100vw - 1rem);
		margin: 0;
		padding: 0.25rem 0;
		border: 1px solid var(--color-edge);
		background: var(--color-surface);
		color: var(--color-ink);
	}
	.menu:popover-open {
		display: flex;
		flex-direction: column;
	}
	[role='menuitem'] {
		justify-content: space-between;
		gap: 1rem;
		width: 100%;
		min-height: 2.5rem;
		padding: 0.375rem 0.875rem;
		border: 0;
		background: none;
		color: var(--color-ink);
		font-weight: 400;
		text-align: left;
	}
	[role='menuitem']:hover,
	[role='menuitem']:focus-visible {
		background: var(--color-page);
	}
	[role='menuitem']:focus-visible {
		outline: 2px solid var(--color-accent);
		outline-offset: -2px;
	}
	.hint {
		font: 400 0.75rem/1.2 var(--font-mono);
		color: var(--color-muted);
	}
	hr {
		margin: 0.25rem 0;
		border: 0;
		border-top: 1px solid var(--color-rule);
	}
	@media (max-width: 47.5rem) {
		.more {
			width: 2.75rem;
			min-height: 2.75rem;
		}
		[role='menuitem'] {
			min-height: 2.75rem;
		}
	}
</style>
