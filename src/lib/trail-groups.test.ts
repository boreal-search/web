import { describe, expect, it } from 'vitest';
import {
	applyGroupOp,
	dropped,
	groupName,
	parseGroupOp,
	shifted,
	type SidebarTrail,
	type TrailSections
} from './trail-groups.js';

const G1 = '30000000-0000-0000-0000-000000000001';
const G2 = '30000000-0000-0000-0000-000000000002';
const T1 = '20000000-0000-0000-0000-000000000001';

const trail = (id: string, updated_at: string): SidebarTrail => ({
	id,
	title: id,
	org_id: null,
	org_name: null,
	updated_at,
	owned: true
});

const sections = (): TrailSections => ({
	org_id: null,
	groups: [
		{ id: 'g1', name: 'Kettle Ridge', collapsed: false, trails: [trail('a', '2026-11-03')] },
		{ id: 'g2', name: 'Starred', collapsed: true, trails: [] }
	],
	recent: [trail('c', '2026-11-05'), trail('b', '2026-11-01')],
	all: false,
	more: false
});

const ids = (ts: SidebarTrail[]) => ts.map((t) => t.id);

describe('parseGroupOp', () => {
	it('accepts each op with valid ids and names', () => {
		expect(parseGroupOp({ op: 'create', name: '  Starred ' })).toEqual({
			op: 'create',
			name: 'Starred',
			trail_id: null
		});
		expect(parseGroupOp({ op: 'file', trail_id: T1, group_id: G1 })).toEqual({
			op: 'file',
			trail_id: T1,
			group_id: G1
		});
		expect(parseGroupOp({ op: 'order', ids: [G2, G1] })).toEqual({ op: 'order', ids: [G2, G1] });
		expect(parseGroupOp({ op: 'collapse', group_id: G1, collapsed: true })).toMatchObject({
			collapsed: true
		});
	});

	it('refuses bad ids, empty names and unknown ops', () => {
		expect(parseGroupOp({ op: 'file', trail_id: 'x', group_id: G1 })).toBeNull();
		expect(parseGroupOp({ op: 'rename', group_id: G1, name: '   ' })).toBeNull();
		expect(parseGroupOp({ op: 'create', name: 'x', trail_id: 'nope' })).toBeNull();
		expect(parseGroupOp({ op: 'collapse', group_id: G1, collapsed: 'yes' })).toBeNull();
		expect(parseGroupOp({ op: 'share' })).toBeNull();
		expect(parseGroupOp(null)).toBeNull();
	});
});

describe('groupName', () => {
	it('is one trimmed line within 80 characters', () => {
		expect(groupName(' Kettle\n Ridge ')).toBe('Kettle Ridge');
		expect(groupName('x'.repeat(100))).toHaveLength(80);
		expect(groupName('')).toBeNull();
	});
});

describe('applyGroupOp', () => {
	it('files a trail from Recent into a group, newest first', () => {
		const s = applyGroupOp(sections(), { op: 'file', trail_id: 'c', group_id: 'g1' });
		expect(ids(s.groups[0].trails)).toEqual(['c', 'a']);
		expect(ids(s.recent)).toEqual(['b']);
	});

	it('moves a trail between groups, keeping one placement', () => {
		const s = applyGroupOp(sections(), { op: 'file', trail_id: 'a', group_id: 'g2' });
		expect(ids(s.groups[0].trails)).toEqual([]);
		expect(ids(s.groups[1].trails)).toEqual(['a']);
	});

	it('returns an unfiled trail to Recent in date order', () => {
		const s = applyGroupOp(sections(), { op: 'unfile', trail_id: 'a' });
		expect(ids(s.recent)).toEqual(['c', 'a', 'b']);
		expect(s.groups[0].trails).toEqual([]);
	});

	it('deleting a group returns its trails to Recent', () => {
		const s = applyGroupOp(sections(), { op: 'delete', group_id: 'g1' });
		expect(s.groups.map((g) => g.id)).toEqual(['g2']);
		expect(ids(s.recent)).toEqual(['c', 'a', 'b']);
	});

	it('reorders, renames and collapses', () => {
		let s = applyGroupOp(sections(), { op: 'order', ids: ['g2', 'g1'] });
		expect(s.groups.map((g) => g.id)).toEqual(['g2', 'g1']);
		s = applyGroupOp(s, { op: 'rename', group_id: 'g1', name: 'EA' });
		s = applyGroupOp(s, { op: 'collapse', group_id: 'g1', collapsed: true });
		expect(s.groups[1]).toMatchObject({ name: 'EA', collapsed: true });
	});

	it('leaves the sections alone for an unknown trail or group', () => {
		const before = sections();
		expect(applyGroupOp(before, { op: 'file', trail_id: 'zz', group_id: 'g1' })).toBe(before);
		expect(applyGroupOp(before, { op: 'unfile', trail_id: 'c' })).toBe(before);
	});
});

describe('shifted and dropped', () => {
	it('moves a group up or down within bounds', () => {
		expect(shifted(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c']);
		expect(shifted(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'c', 'b']);
		expect(shifted(['a', 'b'], 'a', -1)).toBeNull();
	});

	it('drops a group before or after another, null when nothing moves', () => {
		expect(dropped(['a', 'b', 'c'], 'c', 'a', true)).toEqual(['c', 'a', 'b']);
		expect(dropped(['a', 'b', 'c'], 'a', 'c', false)).toEqual(['b', 'c', 'a']);
		expect(dropped(['a', 'b', 'c'], 'a', 'b', true)).toBeNull();
		expect(dropped(['a', 'b'], 'a', 'a', true)).toBeNull();
	});
});
