import { describe, expect, it } from 'vitest';
import {
	answerCheck,
	answerCheckLabel,
	answerMarks,
	answerBlocks,
	answerSegments,
	cleanBoxes,
	markOutlines,
	outsidePage,
	pageOutlines,
	resultAnchorId,
	resultIndex,
	type AnswerBlock,
	type AnswerInline,
	type Mark
} from './answer';
import type { Citation, Highlight } from '#lib/server/engine.types.js';

const results = [
	{ document_id: 'doc-a', page_number: 13 },
	{ document_id: 'doc-b', page_number: 23 }
];
const line: [number, number, number, number] = [0.1, 0.4, 0.9, 0.42];

/** A citation of `marker` (its first occurrence in `text`), on result `ref`'s page. */
function cite(
	text: string,
	marker: string,
	ref: number,
	highlight: Partial<Highlight> = {},
	at: Partial<Citation> = {}
): Citation {
	const start = text.indexOf(marker);
	const r = results[ref - 1] ?? { document_id: 'doc-x', page_number: 1 };
	return {
		ref,
		start,
		end: start + marker.length,
		text: 'cited sentence',
		document_id: r.document_id,
		page_number: r.page_number,
		highlight: { kind: 'text', boxes: [line], quote: 'page words', ...highlight },
		sentence: { start: 0, end: start, status: 'not_checked' },
		status: 'not_checked',
		...at
	};
}

describe('answerSegments', () => {
	it('splits on the citation offsets and carries the boxes', () => {
		const text = 'A is required [1]. B too [2].';
		const segs = answerSegments(
			{ text, citations: [cite(text, '[1]', 1), cite(text, '[2]', 2, { kind: 'table' })] },
			results
		);
		expect(segs.map((s) => (s.kind === 'text' ? s.text : s.marks.map((m) => m.ref)))).toEqual([
			'A is required ',
			[1],
			'. B too ',
			[2],
			'.'
		]);
		expect(answerMarks(segs)).toEqual([
			{
				ref: 1,
				document_id: 'doc-a',
				page_number: 13,
				result: 0,
				kind: 'text',
				boxes: [line],
				frames: [],
				quote: 'page words',
				text: 'cited sentence',
				status: 'not_checked'
			},
			{
				ref: 2,
				document_id: 'doc-b',
				page_number: 23,
				result: 1,
				kind: 'table',
				boxes: [line],
				frames: [],
				quote: 'page words',
				text: 'cited sentence',
				status: 'not_checked'
			}
		]);
	});

	it('uses offsets, not the brackets in the text', () => {
		const text = 'See [1] and [1].';
		const second = text.lastIndexOf('[1]');
		const segs = answerSegments(
			{ text, citations: [cite(text, '[1]', 1, {}, { start: second, end: second + 3 })] },
			results
		);
		expect(segs[0]).toEqual({ kind: 'text', text: 'See [1] and ' });
		expect(segs[1]?.kind).toBe('cite');
	});

	it('groups citations that share a marker', () => {
		const text = 'Both [1, 2].';
		const segs = answerSegments(
			{ text, citations: [cite(text, '[1, 2]', 1), cite(text, '[1, 2]', 2)] },
			results
		);
		expect(segs[1]).toMatchObject({ kind: 'cite', marks: [{ ref: 1 }, { ref: 2 }] });
	});

	it('opens the page unmarked for kind page, ignoring any boxes', () => {
		const text = 'x [1]';
		const [m] = answerMarks(
			answerSegments({ text, citations: [cite(text, '[1]', 1, { kind: 'page' })] }, results)
		);
		expect(m).toMatchObject({ ref: 1, kind: 'page', boxes: [], quote: null });
	});

	it('finds the cited page by document and page, never by results[ref - 1]', () => {
		const text = 'x [1] y [2]';
		// [1] cites the second result's page, [2] the first's: the order the engine gave is kept.
		const citations = [
			cite(text, '[1]', 1, {}, { document_id: 'doc-b', page_number: 23 }),
			cite(text, '[2]', 2, {}, { document_id: 'doc-a', page_number: 13 })
		];
		const marks = answerMarks(answerSegments({ text, citations }, results));
		expect(marks).toMatchObject([
			{ ref: 1, result: 1, document_id: 'doc-b', page_number: 23, boxes: [line] },
			{ ref: 2, result: 0, document_id: 'doc-a', page_number: 13, boxes: [line] }
		]);
		expect(pageOutlines(marks, 0)).toEqual([{ box: line, status: 'not_checked', shape: 'box' }]);
	});

	it('marks a cross-referenced page (absent from results) as outside them, at its locator', () => {
		const text = 'Fines [1]; defined in s. 2 [3].';
		const answer = {
			text,
			citations: [
				cite(text, '[1]', 1),
				// A `via_xref` source: ref after the result pages, its page in no result
				cite(text, '[3]', 3, {}, { document_id: 'doc-a', page_number: 2 })
			]
		};
		const marks = answerMarks(answerSegments(answer, results));
		expect(marks).toMatchObject([
			{ ref: 1, result: 0 },
			{ ref: 3, result: null, document_id: 'doc-a', page_number: 2 }
		]);
		// Its boxes are never drawn on any result's page.
		expect(pageOutlines(marks, 0)).toHaveLength(1);
		expect(pageOutlines(marks, 2)).toEqual([]);
	});

	it('locates a page outside the results through a result in its document, else not at all', () => {
		const titled = [
			{ document_id: 'doc-a', page_number: 13, data_source_id: 'ds-1', document_title: 'Act A' }
		];
		expect(outsidePage(titled, { document_id: 'doc-a', page_number: 2 })).toEqual({
			document_id: 'doc-a',
			page_number: 2,
			data_source_id: 'ds-1',
			document_title: 'Act A'
		});
		expect(outsidePage(titled, { document_id: 'doc-z', page_number: 2 })).toBeNull();
		expect(resultIndex(titled, { document_id: 'doc-a', page_number: 2 })).toBe(-1);
		expect(resultIndex(titled, { document_id: 'doc-a', page_number: 13 })).toBe(0);
	});

	it('is a page mark when every box is unusable', () => {
		const text = 'x [1]';
		const c = cite(text, '[1]', 1, { kind: 'region', boxes: [[0.5, 0.5, 0.5, 0.9]] });
		expect(answerMarks(answerSegments({ text, citations: [c] }, results))[0]?.kind).toBe('page');
	});

	it('keeps markers with bad refs or offsets as text', () => {
		const text = 'x [3] y [1] z';
		const segs = answerSegments(
			{
				text,
				citations: [
					cite(text, '[3]', 1.5),
					cite(text, '[1]', 1, {}, { start: 40, end: 43 }),
					cite(text, '[1]', 1, {}, { start: 9, end: 8 })
				]
			},
			results
		);
		expect(segs).toEqual([{ kind: 'text', text }]);
	});

	it('is plain text with no citations (abstained)', () => {
		expect(answerSegments({ text: 'Not found [1]', citations: [] }, results)).toEqual([
			{ kind: 'text', text: 'Not found [1]' }
		]);
		expect(answerSegments({ text: '', citations: [] }, results)).toEqual([]);
	});

	it('anchors match result positions', () => {
		expect(resultAnchorId(0)).toBe('result-1');
	});
});

describe('cleanBoxes', () => {
	it('clamps to the page and drops degenerate or malformed boxes', () => {
		expect(
			cleanBoxes([
				[-0.1, 0.2, 1.3, 0.25],
				[0.3, 0.3, 0.3, 0.4],
				[0.6, 0.5, 0.2, 0.6],
				[0.1, Number.NaN, 0.2, 0.3],
				[0.1, 0.2, 0.3],
				[1.2, 0.1, 1.5, 0.2]
			])
		).toEqual([[0, 0.2, 1, 0.25]]);
	});
});

describe('outlines', () => {
	type Box = Mark['boxes'][number];
	const para: Box = [0.1, 0.1, 0.9, 0.4];
	const para2: Box = [0.1, 0.5, 0.9, 0.7];
	const other: Box = [0.1, 0.5, 0.2, 0.6];
	const mark = (
		result: number,
		boxes: Box[],
		status: Mark['status'],
		frames: Box[] = []
	): Mark => ({
		ref: result + 1,
		document_id: 'doc-a',
		page_number: result + 1,
		result,
		kind: 'text',
		boxes,
		frames,
		quote: null,
		text: '',
		status
	});

	it('draws a citation with frames as frames and highlighted words', () => {
		expect(markOutlines(mark(0, [line], 'unsupported', [para]))).toEqual([
			{ box: para, status: 'unsupported', shape: 'frame' },
			{ box: line, status: 'unsupported', shape: 'words' }
		]);
	});

	it('draws an older citation, or any other kind, with no frames as boxes', () => {
		expect(markOutlines(mark(0, [line, other], 'verified'))).toEqual([
			{ box: line, status: 'verified', shape: 'box' },
			{ box: other, status: 'verified', shape: 'box' }
		]);
	});

	it("takes frames from the engine's blocks, and none when it sends none", () => {
		const mapped = (highlight: Partial<Citation['highlight']>) => {
			const text = 'Fines reach $1 million for a contravention [1].';
			const citations = [cite(text, '[1]', 1, highlight)];
			return answerMarks(answerSegments({ text, citations }, results))[0]!;
		};
		// As engine fd4c692 sends it: a match across two paragraphs
		const engine: Citation['highlight'] = {
			kind: 'text',
			boxes: [
				[0.0784, 0.3581, 0.4804, 0.372],
				[0.0784, 0.3726, 0.4804, 0.3865]
			],
			quote: '(2) The Minister may …',
			blocks: [
				[0.0784, 0.3161, 0.1943, 0.3487],
				[0.0784, 0.3581, 0.4804, 0.4638]
			]
		};
		expect(mapped(engine)).toMatchObject({ boxes: engine.boxes, frames: engine.blocks });
		expect(mapped({}).frames).toEqual([]);
		const stored = { kind: 'text', boxes: [line], quote: 'q' } as Citation['highlight'];
		expect(mapped(stored).frames).toEqual([]);
		// A page the marker doesn't show: neither boxes nor frames fit it
		expect(mapped({ kind: 'page', blocks: [[0.1, 0.1, 0.9, 0.4]] }).frames).toEqual([]);
	});

	it('draws a paragraph once per page, in the weakest status of the citations in it', () => {
		const framed = (status: Mark['status']) => mark(0, [line], status, [para]);
		const frameOf = (...statuses: Mark['status'][]) =>
			pageOutlines(statuses.map(framed), 0).filter((o) => o.shape === 'frame');

		expect(frameOf('verified', 'verified')).toEqual([
			{ box: para, status: 'verified', shape: 'frame' }
		]);
		expect(frameOf('verified', 'not_checked')).toMatchObject([{ status: 'not_checked' }]);
		expect(frameOf('not_checked', 'verified')).toMatchObject([{ status: 'not_checked' }]);
		expect(frameOf('verified', 'unsupported')).toMatchObject([{ status: 'unsupported' }]);
		expect(frameOf('not_checked', 'unsupported')).toMatchObject([{ status: 'unsupported' }]);
		expect(frameOf('unsupported', 'not_checked', 'verified')).toMatchObject([
			{ status: 'unsupported' }
		]);
	});

	it('keeps frames of different paragraphs apart, never one union of the page', () => {
		const marks = [mark(0, [line], 'verified', [para]), mark(0, [other], 'verified', [para2])];
		expect(pageOutlines(marks, 0).filter((o) => o.shape === 'frame')).toEqual([
			{ box: para, status: 'verified', shape: 'frame' },
			{ box: para2, status: 'verified', shape: 'frame' }
		]);
	});

	it("keeps each highlight's own status in a shared paragraph", () => {
		const marks = [mark(0, [line], 'verified', [para]), mark(0, [other], 'unsupported', [para])];
		expect(pageOutlines(marks, 0)).toEqual([
			{ box: para, status: 'unsupported', shape: 'frame' },
			{ box: line, status: 'verified', shape: 'words' },
			{ box: other, status: 'unsupported', shape: 'words' }
		]);
	});

	it('gives one line cited twice one highlight, in the weaker status', () => {
		const marks = [mark(0, [line], 'verified', [para]), mark(0, [line], 'not_checked', [para])];
		expect(pageOutlines(marks, 0).filter((o) => o.shape === 'words')).toEqual([
			{ box: line, status: 'not_checked', shape: 'words' }
		]);
	});

	it('draws identical boxes without frames once, in the weakest status, per page', () => {
		const marks = [
			mark(0, [line], 'verified'),
			mark(1, [other], 'unsupported'),
			mark(0, [line, other], 'not_checked')
		];
		expect(pageOutlines(marks, 0)).toEqual([
			{ box: line, status: 'not_checked', shape: 'box' },
			{ box: other, status: 'not_checked', shape: 'box' }
		]);
		expect(pageOutlines(marks, 2)).toEqual([]);
	});

	it('does not merge a frame and a highlight with the same box', () => {
		const marks = [mark(0, [para], 'verified', [para])];
		expect(pageOutlines(marks, 0).map((o) => o.shape)).toEqual(['frame', 'words']);
	});
});

describe('citation status', () => {
	const text = 'Fines reach $1 million [1]. Notice is required [2].';
	const statuses = (citations: Citation[]) =>
		answerMarks(answerSegments({ text, citations }, results)).map((m) => m.status);

	it("is the engine's status for each citation", () => {
		expect(
			statuses([
				cite(text, '[1]', 1, {}, { status: 'verified' }),
				cite(text, '[2]', 2, {}, { status: 'unsupported' })
			])
		).toEqual(['verified', 'unsupported']);
	});
});

describe('answerBlocks', () => {
	/** The tree as a compact string: `{status|text|end}` a sentence piece (`end`: its last). */
	const show = (blocks: AnswerBlock[]): string[] => blocks.map(showBlock);
	const showBlock = (b: AnswerBlock): string =>
		b.kind === 'paragraph'
			? `p(${b.children.map(showInline).join('')})`
			: b.kind === 'code'
				? `pre${b.lang ? `:${b.lang}` : ''}(${b.children.map(showInline).join('')})`
				: b.kind === 'part'
					? `part${b.number ?? ''}[${b.heading.map(showInline).join('')}](${b.body.map(showBlock).join('')})`
					: `${b.ordered ? `ol${b.start}` : 'ul'}(${b.items.map((i) => `li(${i.map(showBlock).join('')})`).join('')})`;
	const showInline = (n: AnswerInline): string => {
		if (n.kind === 'break') return '\\n';
		if (n.kind === 'run') {
			const t = n.segments
				.map((s) =>
					s.kind === 'text' ? s.text : `[${s.marks.map((m) => `${m.ref}:${m.status}`).join(' ')}]`
				)
				.join('');
			return n.status === null ? t : `{${n.status}|${t}${n.last ? '|end' : ''}}`;
		}
		const inner = n.children.map(showInline).join('');
		return n.kind === 'strong'
			? `**${inner}**`
			: n.kind === 'emphasis'
				? `_${inner}_`
				: `\`${inner}\``;
	};
	/** Citation of `marker` in `text` for the sentence containing it, both with `status`. */
	const cited = (
		text: string,
		sentence: string,
		marker: string,
		ref: number,
		status: Citation['status']
	) => {
		const s = text.indexOf(sentence);
		const m = s + sentence.indexOf(marker);
		return cite(
			text,
			marker,
			ref,
			{},
			{
				start: m,
				end: m + marker.length,
				sentence: { start: s, end: s + sentence.length, status },
				status
			}
		);
	};
	/** No usable sentence: the marker stands outside any. */
	const NONE = { start: 0, end: 0, status: 'verified' } as const;
	const blocks = (text: string, citations: Citation[]) =>
		show(answerBlocks({ text, citations }, results));

	describe('plain prose', () => {
		// Two cited sentences with plain text before, between and after.
		const text = 'Intro. Fines reach $1 million [1]. Also [2]. Notice is required [1, 2]. End.';
		const span = (sentence: string) => {
			const start = text.indexOf(sentence);
			return { start, end: start + sentence.length };
		};
		const s1 = span('Fines reach $1 million [1].');
		const s2 = span('Notice is required [1, 2].');
		const citations = [
			cite(text, '[1]', 1, {}, { sentence: { ...s1, status: 'verified' }, status: 'verified' }),
			cite(text, '[2]', 2, {}, { sentence: NONE }),
			cite(
				text,
				'[1, 2]',
				1,
				{},
				{ sentence: { ...s2, status: 'verified' }, status: 'unsupported' }
			),
			cite(text, '[1, 2]', 2, {}, { sentence: { ...s2, status: 'verified' }, status: 'verified' })
		];

		it('is one paragraph of sentence pieces, with the text between them unmarked', () => {
			expect(blocks(text, citations)).toEqual([
				'p(Intro. ' +
					'{verified|Fines reach $1 million [1:verified].|end}' +
					// A marker whose sentence offsets are unusable still renders, outside any sentence.
					' Also [2:not_checked]. ' +
					'{verified|Notice is required [1:unsupported 2:verified].|end}' +
					' End.)'
			]);
		});

		it('has the same marks as the flat segments', () => {
			const runs = answerBlocks({ text, citations }, results).flatMap((b) =>
				b.kind === 'paragraph' ? b.children : []
			);
			const segments = runs.flatMap((r) => (r.kind === 'run' ? r.segments : []));
			expect(answerMarks(segments)).toEqual(
				answerMarks(answerSegments({ text, citations }, results))
			);
		});
	});

	it('keeps a marker with its sentence when it runs past the sentence end', () => {
		const t = 'Fines apply [1].';
		const c = cite(t, '[1]', 1, {}, { sentence: { start: 0, end: 13, status: 'unsupported' } });
		expect(blocks(t, [c])).toEqual(['p({unsupported|Fines apply [1:not_checked]|end}.)']);
	});

	it('is one unmarked paragraph when abstained', () => {
		expect(blocks('Not found in the pages searched.', [])).toEqual([
			'p(Not found in the pages searched.)'
		]);
		expect(blocks('', [])).toEqual([]);
	});

	it('renders bold, italic and code around and next to citations', () => {
		const t = 'Fines are **$1 million** [1]. *See* `s. 12` [2]. Also **[1]**.';
		const a = 'Fines are **$1 million** [1].';
		const b = '*See* `s. 12` [2].';
		const last = t.lastIndexOf('[1]');
		expect(
			blocks(t, [
				cited(t, a, '[1]', 1, 'unsupported'),
				cited(t, b, '[2]', 2, 'verified'),
				cite(t, '[1]', 1, {}, { start: last, end: last + 3, sentence: NONE })
			])
		).toEqual([
			'p({unsupported|Fines are }**{unsupported|$1 million}**{unsupported| [1:unsupported].|end} ' +
				'_{verified|See}_{verified| }`{verified|s. 12}`{verified| [2:verified].|end}' +
				' Also **[1:not_checked]**.)'
		]);
	});

	it('gives a sentence spanning a strong node its status on each piece, the end on the last', () => {
		const t = 'The fine is **at most $1 million** in total [1].';
		expect(blocks(t, [cited(t, t, '[1]', 1, 'unsupported')])).toEqual([
			'p({unsupported|The fine is }**{unsupported|at most $1 million}**{unsupported| in total [1:unsupported].|end})'
		]);
	});

	it('renders a bullet list with citations in its items', () => {
		const t = 'Two rules:\n\n- Fines apply [1].\n- Notice is due\n  in writing [2].';
		const a = 'Fines apply [1].';
		const b = 'Notice is due\n  in writing [2].';
		expect(
			blocks(t, [cited(t, a, '[1]', 1, 'verified'), cited(t, b, '[2]', 2, 'unsupported')])
		).toEqual([
			'p(Two rules:)',
			'ul(li(p({verified|Fines apply [1:verified].|end}))' +
				// The item's continuation indent isn't text, but the marker after it still links.
				'li(p({unsupported|Notice is due\nin writing [2:unsupported].|end})))'
		]);
	});

	it('keeps an ordered list start', () => {
		expect(blocks('3. three\n4. four', [])).toEqual(['ol3(li(p(three))li(p(four)))']);
	});

	describe('parts', () => {
		// The engine's multi-part shape: each part's heading is outside every cited sentence.
		const text =
			'1. Species at Risk Act\nThe fine is up to $1,000,000 [1]. It doubles [2].\n\n' +
			'2. **Fisheries** Act\nThe fine is up to $12,000,000 [1, 2].';
		const citations = [
			cited(text, 'The fine is up to $1,000,000 [1].', '[1]', 1, 'verified'),
			cited(text, 'It doubles [2].', '[2]', 2, 'unsupported'),
			cited(text, 'The fine is up to $12,000,000 [1, 2].', '[1, 2]', 1, 'verified'),
			cited(text, 'The fine is up to $12,000,000 [1, 2].', '[1, 2]', 2, 'verified')
		];

		it('puts each numbered heading on its own, its sentences below', () => {
			expect(blocks(text, citations)).toEqual([
				'part1[Species at Risk Act](p({verified|The fine is up to $1,000,000 [1:verified].|end}' +
					' {unsupported|It doubles [2:unsupported].|end}))',
				'part2[**Fisheries** Act](p({verified|The fine is up to $12,000,000 [1:verified 2:verified].|end}))'
			]);
		});

		it('keeps the number an ordered list would show', () => {
			const t = '3. Heading\nBody [1].';
			expect(blocks(t, [cited(t, 'Body [1].', '[1]', 1, 'verified')])).toEqual([
				'part3[Heading](p({verified|Body [1:verified].|end}))'
			]);
		});

		it('reads a numbered line with a marker as a sentence, not a heading', () => {
			const t = '1. Fines apply [1].\nNotice is due [2].';
			const out = blocks(t, [
				cited(t, 'Fines apply [1].', '[1]', 1, 'verified'),
				cited(t, 'Notice is due [2].', '[2]', 2, 'verified')
			]);
			expect(out).toEqual([
				'ol1(li(p({verified|Fines apply [1:verified].|end}\n{verified|Notice is due [2:verified].|end})))'
			]);
		});

		it('reads a first line inside a cited sentence as that sentence', () => {
			const t = '1. Notice is due\n   in writing [1].';
			const s = 'Notice is due\n   in writing [1].';
			expect(blocks(t, [cited(t, s, '[1]', 1, 'verified')])).toEqual([
				'ol1(li(p({verified|Notice is due\nin writing [1:verified].|end})))'
			]);
		});

		it('keeps the other items of a list as a list, numbered where they were', () => {
			const t = '1. one\n2. Heading\nBody [1].\n3. three';
			expect(blocks(t, [cited(t, 'Body [1].', '[1]', 1, 'verified')])).toEqual([
				'ol1(li(p(one)))',
				'part2[Heading](p({verified|Body [1:verified].|end}))',
				'ol3(li(p(three)))'
			]);
		});

		describe('with bold headings', () => {
			// The other multi-part shape: a bold line per part, outside every cited sentence.
			const text =
				'The periods are:\n\n**Under the Impact Assessment Act**\nTwo years [1].\n\n' +
				'**Under the Fisheries Act**\nFive years [2]. It runs from the offence [2].';
			const citations = [
				cited(text, 'Two years [1].', '[1]', 1, 'verified'),
				cited(text, 'Five years [2].', '[2]', 2, 'verified'),
				cited(text, 'It runs from the offence [2].', '[2]', 2, 'unsupported')
			];

			it('puts each bold heading on its own, unnumbered, its sentences below', () => {
				expect(blocks(text, citations)).toEqual([
					'p(The periods are:)',
					'part[**Under the Impact Assessment Act**](p({verified|Two years [1:verified].|end}))',
					'part[**Under the Fisheries Act**](p({verified|Five years [2:verified].|end}' +
						' {unsupported|It runs from the offence [2:unsupported].|end}))'
				]);
			});

			it('leaves bold text that continues on its line a paragraph', () => {
				expect(blocks('**Note** the Act\napplies.', [])).toEqual(['p(**Note** the Act\napplies.)']);
			});

			it('leaves a bold line with nothing below it a paragraph', () => {
				expect(blocks('**Heading**\n\nBody.', [])).toEqual(['p(**Heading**)', 'p(Body.)']);
			});

			it('reads a bold first line inside a cited sentence as that sentence', () => {
				const t = '**Fines apply**\nto all [1].';
				expect(blocks(t, [cited(t, t, '[1]', 1, 'verified')])).toEqual([
					'p(**{verified|Fines apply}**{verified|\nto all [1:verified].|end})'
				]);
			});
		});

		it('leaves single-line items and bullet lists alone', () => {
			expect(blocks('1. one\n2. two', [])).toEqual(['ol1(li(p(one))li(p(two)))']);
			expect(blocks('- Heading\n  Body.', [])).toEqual(['ul(li(p(Heading\nBody.)))']);
		});
	});

	it('keeps markers after an escaped character', () => {
		const t = 'A \\*star\\* rule [1].';
		expect(blocks(t, [cited(t, t, '[1]', 1, 'verified')])).toEqual([
			'p({verified|A *star* rule [1:verified].|end})'
		]);
	});

	it('shows a text node it cannot place in the source as plain text', () => {
		const t = 'A &#42; rule [1].';
		expect(blocks(t, [cited(t, t, '[1]', 1, 'verified')])).toEqual([
			'p({verified|A * rule [1].|end})'
		]);
	});

	it('shows a link as its text only', () => {
		const t = 'See [the act](https://evil.example/x) [1].';
		const out = answerBlocks({ text: t, citations: [cited(t, t, '[1]', 1, 'verified')] }, results);
		expect(show(out)).toEqual([
			'p({verified|See }{verified|the act}{verified| [1:verified].|end})'
		]);
		expect(JSON.stringify(out)).not.toContain('evil');
	});

	it('drops a marker that crosses a node boundary to text', () => {
		const t = 'A rule *[1]* applies.';
		const at = t.indexOf('*[1]');
		expect(blocks(t, [cite(t, '[1]', 1, {}, { start: at, end: at + 4, sentence: NONE })])).toEqual([
			'p(A rule _[1]_ applies.)'
		]);
	});

	it('renders partial markdown as text, markers still linked', () => {
		const t = '**unclosed [1]';
		expect(blocks(t, [cited(t, t, '[1]', 1, 'verified')])).toEqual([
			'p({verified|**unclosed [1:verified]|end})'
		]);
	});

	describe('code', () => {
		it('keeps inline code as code, its backticks gone', () => {
			expect(blocks('Run `make all` first.', [])).toEqual(['p(Run `make all` first.)']);
		});

		it('makes a single-line fence on its own line a code block', () => {
			const t = 'To build the image:\n``` make armv8_aos_m0_image.efi ```\nThen flash it.';
			expect(blocks(t, [])).toEqual([
				'p(To build the image:\n)',
				'pre(make armv8_aos_m0_image.efi)',
				'p(\nThen flash it.)'
			]);
			expect(blocks('``` make x ```', [])).toEqual(['pre(make x)']);
		});

		it('keeps a single-line fence inside a sentence inline', () => {
			expect(blocks('Run ``` make x ``` now.', [])).toEqual(['p(Run `make x` now.)']);
		});

		it('keeps a multi-line fence verbatim, with its language and indentation', () => {
			const t = 'Build:\n\n```sh\ncd src\n  make -j4  [1]\n\nmake install\n```\n\nDone.';
			expect(blocks(t, [])).toEqual([
				'p(Build:)',
				'pre:sh(cd src\n  make -j4  [1]\n\nmake install)',
				'p(Done.)'
			]);
		});

		it('links a citation right after code', () => {
			const t = 'Build with `make all` [1]. Next.';
			expect(blocks(t, [cited(t, 'Build with `make all` [1].', '[1]', 1, 'verified')])).toEqual([
				'p({verified|Build with }`{verified|make all}`{verified| [1:verified].|end} Next.)'
			]);
			const f = '``` make x ``` [2]';
			expect(blocks(f, [cited(f, f, '[2]', 2, 'verified')])).toEqual([
				'p(`{verified|make x}`{verified| [2:verified]|end})'
			]);
		});

		it('keeps code whole when a sentence ends inside it, a marker in it stays text', () => {
			const t = 'Use `a. b [1]` here [1].';
			const end = t.indexOf(' b');
			const c = cite(
				t,
				'[1]',
				1,
				{},
				{
					start: t.lastIndexOf('[1]'),
					end: t.lastIndexOf('[1]') + 3,
					sentence: { start: 0, end, status: 'unsupported' }
				}
			);
			expect(blocks(t, [c])).toEqual([
				'p({unsupported|Use }`{unsupported|a.|end} b [1]` here [1:not_checked].)'
			]);
			const f = '```\nfoo. bar\n```';
			const at = f.indexOf(' bar');
			expect(
				blocks(f, [
					cite(
						f,
						'foo',
						1,
						{},
						{ start: 0, end: 0, sentence: { start: 0, end: at, status: 'verified' } }
					)
				])
			).toEqual(['pre({verified|foo.|end} bar)']);
		});

		it('leaves HTML in code and prose as text', () => {
			const t =
				'<script>alert(1)</script>\n\n`<img onerror=x>` and <b>bold</b>\n\n```html\n<b>x</b>\n```';
			expect(blocks(t, [])).toEqual([
				'p(<script>alert(1)</script>)',
				'p(`<img onerror=x>` and <b>bold</b>)',
				'pre:html(<b>x</b>)'
			]);
		});
	});

	it('shows headings as bold paragraphs and other constructs as their source text', () => {
		const t = '# Title\n\n> quoted [1]\n\n```\ncode\n```\n\n<b>x</b>\n\n![img](y)\n\n---';
		const at = t.indexOf('[1]');
		expect(blocks(t, [cite(t, '[1]', 1, {}, { start: at, end: at + 3, sentence: NONE })])).toEqual([
			'p(**Title**)',
			'p(quoted [1:not_checked])',
			'pre(code)',
			'p(<b>x</b>)',
			'p(![img](y))',
			'p(---)'
		]);
	});
});

describe('answerCheck', () => {
	const readout = (sentences: number, sentences_verified: number) => ({
		pages_used: 1,
		sentences,
		sentences_verified,
		generation_ms: 1,
		verify_ms: 1,
		total_ms: 2
	});
	const verification = { supported: 0, total: 0, claims: [] };
	const unsupportedSentence = cite(
		'x [1]',
		'[1]',
		1,
		{},
		{
			sentence: { start: 0, end: 5, status: 'unsupported' }
		}
	);

	it('is not found when the engine abstained, whatever the check said', () => {
		const check = answerCheck({
			abstained: true,
			verification,
			readout: readout(1, 1),
			citations: []
		});
		expect(check).toEqual({ state: 'not_found' });
		expect(answerCheckLabel(check)).toBe('Not found in the pages searched');
	});

	it('is not checked, never verified, when the check did not run', () => {
		const check = answerCheck({
			abstained: false,
			verification: null,
			readout: readout(2, 0),
			citations: []
		});
		expect(check).toEqual({ state: 'not_checked' });
		expect(answerCheckLabel(check)).toBe('Not checked');
	});

	it('is not checked when no sentence carries a citation', () => {
		expect(
			answerCheck({ abstained: false, verification, readout: readout(0, 0), citations: [] }).state
		).toBe('not_checked');
	});

	it('counts verified and unsupported sentences', () => {
		const check = answerCheck({
			abstained: false,
			verification,
			readout: readout(2, 1),
			citations: [unsupportedSentence, unsupportedSentence]
		});
		expect(check).toEqual({ state: 'checked', verified: 1, unsupported: 1, total: 2 });
		expect(answerCheckLabel(check)).toBe('1 of 2 sentences verified');
		expect(answerCheckLabel({ state: 'checked', verified: 1, unsupported: 0, total: 1 })).toBe(
			'1 of 1 sentence verified'
		);
	});
});
