import { describe, expect, it } from 'vitest';
import { applyGraphData, DEFAULT_METRICS, layoutGraph, type GraphSpec } from './model.ts';

const { nodeWidth, nodeHeight, colGap, rowGap, padding, titleHeight } = DEFAULT_METRICS;
const COL = nodeWidth + colGap;
const ROW = nodeHeight + rowGap;

const nodes = (layout: ReturnType<typeof layoutGraph>) =>
  Object.fromEntries(layout.groups.flatMap((g) => g.nodes.map((n) => [n.id, n] as const)));

describe('layoutGraph', () => {
  it('stacks group nodes top to bottom from the anchor', () => {
    const layout = layoutGraph({ groups: [{ id: 'g', col: 0, row: 0, nodes: ['a', 'b', 'c'] }] });
    const placed = nodes(layout);
    expect(placed.a!.rect).toMatchObject({ x: padding, y: padding, width: nodeWidth, height: nodeHeight });
    expect(placed.b!.rect.y).toBe(padding + ROW);
    expect(placed.c!.rect.y).toBe(padding + 2 * ROW);
    expect(layout.width).toBe(nodeWidth + 2 * padding);
    expect(layout.height).toBe(2 * ROW + nodeHeight + 2 * padding);
  });

  it('places groups on the grid and lets nodes override their cell', () => {
    const layout = layoutGraph({
      groups: [
        { id: 'g1', col: 0, row: 0, nodes: ['a'] },
        { id: 'g2', col: 2, row: 1, nodes: ['b', { id: 'c', col: 1, row: -1 }, 'd'] },
      ],
    });
    const placed = nodes(layout);
    expect(placed.b!.rect).toMatchObject({ x: padding + 2 * COL, y: padding + ROW });
    expect(placed.c!.rect).toMatchObject({ x: padding + 3 * COL, y: padding });
    // After an override, stacking continues below it in its column
    expect(placed.d!.rect).toMatchObject({ x: padding + 3 * COL, y: padding + ROW });
  });

  it('normalizes negative and fractional cells to start at the padding', () => {
    const layout = layoutGraph({ groups: [{ id: 'g', col: -1.5, row: -2, nodes: ['a'] }] });
    expect(nodes(layout).a!.rect).toMatchObject({ x: padding, y: padding });
  });

  it('puts the title above the group top-left node and reserves space for it', () => {
    const layout = layoutGraph({
      groups: [{ id: 'g', title: 'Group', col: 0, row: 0, nodes: ['a', { id: 'b', col: 1, row: -1 }] }],
    });
    const group = layout.groups[0]!;
    expect(group.titleAt).toEqual({ x: padding, y: padding });
    expect(nodes(layout).b!.rect.y).toBe(padding + titleHeight);
  });

  it('uses the id as label by default and normalizes badges', () => {
    const placed = nodes(
      layoutGraph({ groups: [{ id: 'g', col: 0, row: 0, nodes: [{ id: 'a', badge: 'W' }, { id: 'b', label: 'B' }] }] })
    );
    expect(placed.a).toMatchObject({ label: 'a', badge: { text: 'W' } });
    expect(placed.b!.label).toBe('B');
  });

  it('routes edges and gives them default ids', () => {
    const layout = layoutGraph({
      groups: [{ id: 'g', col: 0, row: 0, nodes: ['a', 'b'] }],
      edges: [{ from: 'a', to: 'b', label: '1s' }],
    });
    expect(layout.edges[0]).toMatchObject({ id: 'a->b', style: 'solid', label: '1s' });
    expect(layout.edges[0]!.points).toEqual([
      { x: padding + nodeWidth / 2, y: padding + nodeHeight },
      { x: padding + nodeWidth / 2, y: padding + ROW },
    ]);
  });

  it('applies metric overrides', () => {
    const layout = layoutGraph({ metrics: { nodeWidth: 10, padding: 0 }, groups: [{ id: 'g', col: 1, row: 0, nodes: ['a'] }] });
    expect(layout.width).toBe(10);
  });

  it('handles an empty spec', () => {
    expect(layoutGraph({ groups: [] })).toMatchObject({ width: 2 * padding, height: 2 * padding, groups: [], edges: [] });
  });

  it.each<[string, GraphSpec, string]>([
    ['duplicate group', { groups: [{ id: 'g', col: 0, row: 0, nodes: [] }, { id: 'g', col: 1, row: 0, nodes: [] }] }, 'Group #1: duplicate group id "g"'],
    ['duplicate node', { groups: [{ id: 'g', col: 0, row: 0, nodes: ['a', 'a'] }] }, 'Group #0 "g", node #1: duplicate node id "a"'],
    ['bad cell', { groups: [{ id: 'g', col: Number.NaN, row: 0, nodes: [] }] }, 'Group #0 "g": col and row must be finite numbers'],
    ['overlap', { groups: [{ id: 'g', col: 0, row: 0, nodes: ['a'] }, { id: 'h', col: 0.5, row: 0, nodes: ['b'] }] }, 'Node "b" (group "h") overlaps node "a" (group "g")'],
    ['unknown edge target', { groups: [{ id: 'g', col: 0, row: 0, nodes: ['a'] }], edges: [{ from: 'a', to: 'x' }] }, 'Edge #0: unknown node "x" in to'],
    ['self loop', { groups: [{ id: 'g', col: 0, row: 0, nodes: ['a'] }], edges: [{ from: 'a', to: 'a' }] }, 'Edge #0: self-loops are not supported ("a")'],
    ['duplicate edge', { groups: [{ id: 'g', col: 0, row: 0, nodes: ['a', 'b'] }], edges: [{ from: 'a', to: 'b' }, { from: 'a', to: 'b' }] }, 'Edge #1: duplicate edge id "a->b"'],
    ['bad metric', { metrics: { nodeWidth: -1 }, groups: [] }, 'Metrics: nodeWidth must be a non-negative finite number'],
  ])('throws on %s', (_, spec, message) => {
    expect(() => layoutGraph(spec)).toThrow(message);
  });
});

describe('applyGraphData', () => {
  const layout = layoutGraph({
    groups: [
      { id: 'g', col: 0, row: 0, nodes: ['a', 'b', 'c'] },
      { id: 'm', col: 1, row: 0, muted: true, nodes: ['x'] },
    ],
    edges: [
      { from: 'a', to: 'b', label: 'spec' },
      { from: 'b', to: 'c' },
      { from: 'a', to: 'x' },
    ],
  });
  const byId = (applied: ReturnType<typeof applyGraphData>) => ({
    nodes: nodes(applied),
    edges: Object.fromEntries(applied.edges.map((e) => [e.id, e] as const)),
  });

  it('merges node and edge data by id', () => {
    const { nodes: n, edges: e } = byId(
      applyGraphData(layout, {
        nodes: { a: { state: 'success', label: 'A', badge: 'W', tooltip: 'tip' } },
        edges: { 'a->b': { state: 'error', label: '41s' } },
      })
    );
    expect(n.a).toMatchObject({ state: 'success', label: 'A', badge: { text: 'W' }, tooltip: 'tip' });
    expect(e['a->b']).toMatchObject({ state: 'error', label: '41s' });
    expect(e['b->c']!.state).toBeUndefined();
  });

  it('mutes muted groups and their edges', () => {
    const { nodes: n, edges: e } = byId(applyGraphData(layout, {}));
    expect(n.x!.state).toBe('muted');
    expect(e['a->x']!.state).toBe('muted');
    expect(e['a->b']!.label).toBe('spec');
  });

  it('dims nodes without data when missing is "dim"', () => {
    const { nodes: n, edges: e } = byId(applyGraphData(layout, { missing: 'dim', nodes: { a: {}, b: {} } }));
    expect(n.a!.state).toBeUndefined();
    expect(n.c!.state).toBe('muted');
    expect(e['b->c']!.state).toBe('muted');
  });

  it('lets an explicit edge state win over muting', () => {
    const { edges: e } = byId(applyGraphData(layout, { edges: { 'a->x': { state: 'success' } } }));
    expect(e['a->x']!.state).toBe('success');
  });

  it('ignores unknown ids and inherited keys', () => {
    expect(() => applyGraphData(layout, { nodes: { nope: { state: 'error' } } })).not.toThrow();
    expect(nodes(applyGraphData(layout, { missing: 'dim', nodes: {} })).a!.state).toBe('muted');
  });

  it('throws on invalid states', () => {
    expect(() => applyGraphData(layout, { nodes: { a: { state: 'bad' as never } } })).toThrow(
      'Data node "a": state must be one of'
    );
    expect(() => applyGraphData(layout, { edges: { 'a->b': { state: 'info' as never } } })).toThrow(
      'Data edge "a->b": state must be one of'
    );
  });
});

describe('node colour and duration heat', () => {
  const spec: GraphSpec = {
    groups: [
      { id: 'g', col: 0, row: 0, color: '#123456', nodes: ['plain', { id: 'own', color: 'red' }] },
      { id: 'h', col: 1, row: 0, nodes: ['none'] },
    ],
  };

  it('takes the node colour over the group colour', () => {
    const placed = nodes(layoutGraph(spec));
    expect(placed.plain!.color).toBe('#123456');
    expect(placed.own!.color).toBe('red');
    expect(placed.none!.color).toBeUndefined();
  });

  it('turns data durations into heat between the shortest (0) and the longest (1), ignoring unknown ids', () => {
    const placed = nodes(
      applyGraphData(layoutGraph(spec), { nodes: { plain: { duration: 10 }, own: { duration: 30 }, none: {}, nope: { duration: 1000 } } })
    );
    expect(placed.plain!.heat).toBe(0);
    expect(placed.own!.heat).toBe(1);
    expect(placed.none!.heat).toBeUndefined();
  });

  it('gives every node heat 0 when all durations are equal', () => {
    const placed = nodes(applyGraphData(layoutGraph(spec), { nodes: { plain: { duration: 5 }, own: { duration: 5 } } }));
    expect([placed.plain!.heat, placed.own!.heat]).toEqual([0, 0]);
  });

  it('throws on colours that are blank or could leak out of the inline style', () => {
    expect(() => layoutGraph({ groups: [{ id: 'g', col: 0, row: 0, color: ' ', nodes: [] }] })).toThrow(
      'Group #0 "g": color must be a CSS colour string'
    );
    expect(() => layoutGraph({ groups: [{ id: 'g', col: 0, row: 0, nodes: [{ id: 'a', color: 'red; top: 0' }] }] })).toThrow(
      '"a": color must be a CSS colour string'
    );
    expect(() => applyGraphData(layoutGraph(spec), { nodes: { plain: { duration: -1 } } })).toThrow(
      'Data node "plain": duration must be a non-negative finite number'
    );
  });
});
