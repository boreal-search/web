<!--
	One citation marker in a summary (`[1]`, or `[1, 2]` with one link per ref), each ref coloured
	by its own citation's status. A ref to a result links to its row (the page shows it: `onchoose`);
	a page outside the results (cross-referenced) opens its PDF when a result in the same document
	locates it, else stays text with its locator. `onfocus`/`onblur`: a ref in the sentence has focus.
-->
<script lang="ts">
	import { outsidePage, resultAnchorId, type Mark } from '#lib/answer.js';
	import type { StepResult } from '#lib/trail.js';
	import { pdfHref } from './evidence.svelte.js';

	let {
		marks,
		results,
		active,
		onchoose,
		onfocus,
		onblur
	}: {
		marks: Mark[];
		results: StepResult[];
		active: Mark | null;
		onchoose: (m: Mark, from: HTMLElement | null) => void;
		onfocus: () => void;
		onblur: () => void;
	} = $props();

	let one = $derived(marks.length === 1);

	const STATUS_WORD = {
		verified: 'verified',
		unsupported: 'unsupported',
		not_checked: 'not checked'
	};

	const markLabel = (m: Mark) => {
		const status = STATUS_WORD[m.status];
		if (m.result !== null)
			return (
				`Result ${m.result + 1}, page ${m.page_number}, ${status}` +
				(m.boxes.length > 0 ? ', cited text outlined' : '')
			);
		const doc = outsidePage(results, m);
		return doc
			? `Page ${m.page_number} of ${doc.document_title}, not in the results, ${status}, opens the PDF`
			: `Page ${m.page_number} of a document not in the results, ${status}`;
	};
</script>

<span class="cite"
	>{#if !one}[{/if}{#each marks as m, k (m.ref)}{#if k > 0},
		{/if}{@const out = m.result === null ? outsidePage(results, m) : null}{#if m.result !== null}<a
				href="#{resultAnchorId(m.result)}"
				data-status={m.status}
				class={{ on: active === m }}
				aria-label={markLabel(m)}
				onfocus={() => {
					onfocus();
					onchoose(m, null);
				}}
				{onblur}
				onclick={(e) => {
					// The page shows the result (and may open an overlay); no hash entry in history.
					e.preventDefault();
					onchoose(m, e.currentTarget);
				}}>{one ? `[${m.ref}]` : m.ref}</a
			>{:else if out}<a
				href={pdfHref(out)}
				target="_blank"
				rel="external noopener"
				title={markLabel(m)}
				data-status={m.status}
				aria-label={markLabel(m)}
				{onfocus}
				{onblur}>{one ? `[${m.ref}]` : m.ref}</a
			>{:else}<span data-status={m.status} title={markLabel(m)}
				>{one ? `[${m.ref}]` : m.ref}<span class="sr-only">, {markLabel(m)}</span></span
			>{/if}{/each}{#if !one}]{/if}</span
>

<style>
	.cite {
		font: 500 0.8125rem/1 var(--font-mono);
		font-variant-numeric: tabular-nums;
		padding: 0 0.1em;
		white-space: nowrap;
		color: var(--color-muted);
	}
	/* Each marker by its own citation: green only where the check confirmed it. */
	.cite a,
	.cite span[data-status] {
		color: var(--color-muted);
	}
	.cite :is(a, span)[data-status='verified'] {
		color: var(--color-verified);
	}
	.cite :is(a, span)[data-status='unsupported'] {
		color: var(--color-unsupported);
	}
	.cite a.on {
		background: var(--color-highlight);
	}
</style>
