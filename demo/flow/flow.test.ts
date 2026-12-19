import { describe, expect, it } from 'vitest';
import type { GraphSpec } from '../../src/components/graph/index.ts';
import { flowGraphData, flowTimeline, nodeIdAt, type FlowEvent } from './flow.ts';

const spec: GraphSpec = {
  groups: [
    { id: 'a', title: 'A', col: 0, row: 0, nodes: [{ id: 'start', label: 'Start' }, 'check'] },
    { id: 'b', col: 1, row: 0, nodes: ['done', 'skipped'] },
    { id: 'empty', col: 2, row: 0, nodes: ['never'] },
  ],
  edges: [
    { from: 'start', to: 'check' },
    { from: 'check', to: 'done' },
    { from: 'check', to: 'skipped' },
  ],
};

const events: FlowEvent[] = [
  { node: 'done', start: 20, end: 30 },
  { node: 'check', start: 5, end: 8, error: true },
  { node: 'start', start: 0, end: 4, metadata: { k: 'v' } },
];

describe('flowTimeline', () => {
  it('makes one track per group with events, sorted by start, and maps refs back to node ids', () => {
    const flow = flowTimeline(spec, events, { a: 'red' });
    expect(flow.tracks).toEqual([
      {
        subtitle: 'A',
        color: 'red',
        nodes: [
          { name: 'Start', start: 0, end: 4, metadata: { k: 'v' } },
          { name: 'check', start: 5, end: 8, metadata: undefined },
        ],
      },
      { subtitle: 'b', color: undefined, nodes: [{ name: 'done', start: 20, end: 30, metadata: undefined }] },
    ]);
    expect(nodeIdAt(flow, { track: 0, index: 1 })).toBe('check');
    expect(nodeIdAt(flow, { track: 1, index: 0 })).toBe('done');
    expect(nodeIdAt(flow, { track: 5, index: 0 })).toBeNull();
    expect(nodeIdAt(flow, null)).toBeNull();
  });

  it('throws on an event for an unknown node', () => {
    expect(() => flowTimeline(spec, [{ node: 'nope', start: 0, end: 1 }])).toThrow('unknown node "nope"');
  });
});

describe('flowGraphData', () => {
  it('colours events, dims the rest and labels edges with the wait', () => {
    const data = flowGraphData(spec, events);
    expect(data.missing).toBe('dim');
    expect(data.nodes).toMatchObject({ start: { state: 'success' }, check: { state: 'error' }, done: { state: 'success' } });
    expect(data.nodes?.skipped).toBeUndefined();
    expect(data.nodes?.start?.tooltip).toBe('start: 0:00 – 0:04');
    expect(data.edges).toEqual({
      'start->check': { state: 'error', label: 'wait 0:01' },
      'check->done': { state: 'success', label: 'wait 0:12' },
    });
  });

  it('replays up to the pinned time: later events are absent, a running one is a warning', () => {
    const data = flowGraphData(spec, events, { time: 6, selected: null });
    expect(Object.keys(data.nodes ?? {}).sort()).toEqual(['check', 'start']);
    expect(data.nodes?.check?.state).toBe('error');
    expect(flowGraphData(spec, events, { time: 25, selected: null }).nodes?.done).toMatchObject({
      state: 'warning',
      tooltip: 'done: 0:20 – 0:30 (running)',
    });
  });

  it('marks the selected node', () => {
    const data = flowGraphData(spec, events, { time: null, selected: 'done' });
    expect(data.nodes).toMatchObject({ start: { state: 'success' }, check: { state: 'error' }, done: { state: 'info' } });
  });
});
