import { describe, expect, it } from 'vitest';
import type { GraphSpec } from '../../src/components/graph/index.ts';
import { flowGraphData, flowTimeline, nodeIdAt, refOf, type FlowEvent } from './flow.ts';

const spec: GraphSpec = {
  groups: [
    { id: 'a', title: 'A', col: 0, row: 0, color: 'red', nodes: [{ id: 'start', label: 'Start' }, 'check'] },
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
  { node: 'check', start: 5, end: 8 },
  { node: 'start', start: 0, end: 4, metadata: { k: 'v' } },
];

describe('flowTimeline', () => {
  it('makes one track per group with events, sorted by start, and maps refs back to node ids', () => {
    const flow = flowTimeline(spec, events);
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
    expect(refOf(flow, 'check')).toEqual({ track: 0, index: 1 });
    expect(refOf(flow, 'skipped')).toBeNull();
    expect(refOf(flow, null)).toBeNull();
  });

  it('throws on an event for an unknown node', () => {
    expect(() => flowTimeline(spec, [{ node: 'nope', start: 0, end: 1 }])).toThrow('unknown node "nope"');
  });
});

describe('flowGraphData', () => {
  it('leaves events stateless so they keep the group colour, adds durations, dims the rest and labels edges with the wait', () => {
    const data = flowGraphData(spec, events);
    expect(data.missing).toBe('dim');
    expect(data.nodes).toEqual({
      start: { duration: 4, tooltip: 'start: 0:00 – 0:04' },
      check: { duration: 3, tooltip: 'check: 0:05 – 0:08' },
      done: { duration: 10, tooltip: 'done: 0:20 – 0:30' },
    });
    expect(data.edges).toEqual({ 'start->check': { label: 'wait 0:01' }, 'check->done': { label: 'wait 0:12' } });
  });

  it('replays up to the pinned time: later events are muted but keep their duration, running ones say so', () => {
    const data = flowGraphData(spec, events, 6);
    expect(data.nodes?.done).toMatchObject({ state: 'muted', duration: 10 });
    expect(data.nodes?.check?.state).toBeUndefined();
    expect(Object.keys(data.edges ?? {})).toEqual(['start->check']);
    expect(flowGraphData(spec, events, 25).nodes?.done).toEqual({ duration: 10, tooltip: 'done: 0:20 – 0:30 (running)' });
  });
});
