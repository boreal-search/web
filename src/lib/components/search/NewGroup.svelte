<!--
	"New group…" from the trail menu: name a group in this context and file the trail in it. With
	no groups yet the name starts as "Starred". A taken name or the 50-group cap shows here.
-->
<script lang="ts">
	import { invalidate } from '$app/navigation';
	import Modal from '#lib/components/Modal.svelte';
	import { TRAILS_DEPENDENCY } from './layout-prefs.js';
	import { GROUP_NAME_MAX, groupName, sendGroupOp, SUGGESTED_GROUP } from '#lib/trail-groups.js';

	let {
		open = $bindable(false),
		trailId,
		first,
		onclose
	}: {
		open?: boolean;
		trailId: string;
		/** The user has no groups here yet: suggest "Starred". */
		first: boolean;
		onclose: () => void;
	} = $props();

	const id = $props.id();
	let problem = $state<string | null>(null);
	let saving = $state(false);

	async function submit(e: SubmitEvent & { currentTarget: HTMLFormElement }) {
		e.preventDefault();
		const name = groupName(new FormData(e.currentTarget).get('name'));
		if (!name) return;
		saving = true;
		problem = await sendGroupOp({ op: 'create', name, trail_id: trailId });
		await invalidate(TRAILS_DEPENDENCY);
		saving = false;
		if (!problem) open = false;
	}
</script>

<Modal
	bind:open
	title="New group"
	onclose={() => {
		problem = null;
		onclose();
	}}
>
	{#if open}
		<form class="stack" onsubmit={submit}>
			<div class="field">
				<label for="{id}-name">Name</label>
				<!-- svelte-ignore a11y_autofocus -->
				<input
					id="{id}-name"
					name="name"
					value={first ? SUGGESTED_GROUP : ''}
					maxlength={GROUP_NAME_MAX}
					required
					autofocus
					aria-invalid={problem ? 'true' : undefined}
					aria-describedby={problem ? `${id}-problem` : `${id}-help`}
				/>
				<p class="help" id="{id}-help">Only you see your groups. This trail goes in it.</p>
				{#if problem}<p class="field-error" id="{id}-problem">{problem}</p>{/if}
			</div>
			<div class="actions">
				<button type="submit" class="primary" disabled={saving}>Create group</button>
				<button type="button" onclick={() => (open = false)}>Cancel</button>
			</div>
		</form>
	{/if}
</Modal>
