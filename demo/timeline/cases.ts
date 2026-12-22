import type { NodeRef, TimeFormatter, TimelineHighlight, TimelineNode, TimelineSort, TimelineTrack } from '../../src/components/timeline/index.ts';

export interface DemoCase {
  title: string;
  /** Single track shorthand; ignored when `tracks` is set. */
  nodes?: TimelineNode[];
  tracks?: TimelineTrack[];
  /** Inline style applied to the host, e.g. theme variable overrides. */
  hostStyle?: string;
  formatTime?: TimeFormatter;
  /** Seconds per value unit, e.g. 0.001 for epoch milliseconds. */
  timeUnit?: number;
  /** Pinned time cursor on load (absolute time). */
  selectedTime?: number;
  /** Selected node on load. */
  selectedNode?: NodeRef;
  /** Highlight mode on load. */
  highlight?: TimelineHighlight;
  /** Track order on load. */
  sort?: TimelineSort;
  /** Search field text on load. */
  searchQuery?: string;
  /** Hides the search field (`hide-search`). */
  hideSearch?: boolean;
  /** Shows the details panel. */
  details?: boolean;
  /** Zoom on load. */
  zoom?: number;
  /** Custom empty-state text for the details panel (`details-empty` slot). */
  detailsEmpty?: string;
}

const formatUtcClock: TimeFormatter = (_offset, value) => new Date(value).toISOString().slice(11, 16);

// Deterministic PRNG so the generated cases look the same on every reload
function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % 2 ** 32;
    return state / 2 ** 32;
  };
}

function generateSequential(count: number, seed: number): TimelineNode[] {
  const random = seededRandom(seed);
  let cursor = 0;
  return Array.from({ length: count }, (_, index) => {
    const start = cursor + Math.floor(random() * 5);
    const end = start + 1 + Math.floor(random() * 20);
    cursor = end;
    return { name: `node-${index}`, start, end };
  });
}

const HOUR = 3_600_000;
const epochBase = Date.UTC(2026, 11, 19, 9);

function generateTracks(count: number, nodesPerTrack: number): TimelineTrack[] {
  return Array.from({ length: count }, (_, index) => ({
    label: `track-${index}`,
    nodes: generateSequential(nodesPerTrack, 10 + index),
  }));
}

const deploymentTracks: TimelineTrack[] = [
  {
    subtitle: 'VMs',
    nodes: [
      {
        name: 'Initialization',
        start: 0,
        end: 22,
        metadata: { instance: 'i-0a1b2c3d4e5f', type: 'm6i.xlarge', zone: 'eu-west-1a' },
      },
      {
        name: 'Downloading',
        start: 25,
        end: 65,
        metadata: { image: 'registry.example.com/app:1.42.0', size: '1.8 GB', source: 'ECR' },
      },
    ],
  },
  {
    subtitle: 'Memory',
    nodes: [
      { name: 'Initialization', start: 7, end: 29, metadata: { allocated: '16 GiB', swap: 'disabled' } },
      // No metadata on purpose
      { name: 'Downloading', start: 30, end: 65 },
    ],
  },
];

const ciTracks: TimelineTrack[] = [
  {
    label: 'build',
    color: '#7048e8',
    nodes: [
      { name: 'checkout', start: 0, end: 8 },
      { name: 'compile', start: 8, end: 95 },
      { name: 'package', start: 95, end: 120 },
    ],
  },
  {
    label: 'test',
    color: 'light-dark(#0c8599, #15aabf)',
    nodes: [
      { name: 'unit', start: 96, end: 160 },
      { name: 'integration', start: 125, end: 260 },
    ],
  },
  {
    label: 'deploy',
    nodes: [
      { name: 'staging', start: 265, end: 300 },
      { name: 'smoke', start: 300, end: 318 },
      { name: 'production', start: 330, end: 382 },
    ],
  },
];

export const demoCases: DemoCase[] = [
  {
    title: 'Track colours',
    // build and test set color (test uses light-dark()); deploy has none and keeps --timeline-node-bg. Hover and
    // selected shades derive from each colour.
    selectedNode: { track: 0, index: 1 },
    tracks: ciTracks,
  },
  {
    title: 'Nodes without an end',
    // end missing (or null): the node started but never finished. It fades out right before the next node of its track
    // starts (smoke, verify), or runs past the latest time to the end of the timeline when nothing follows (integration,
    // production). Its end time is blank, the details say "no end" and "≥" the duration. Two open nodes in a row
    // (smoke, canary) chain. Also with track colours, in the heat-map (switch the dropdown) and selected (smoke).
    details: true,
    selectedNode: { track: 2, index: 1 },
    tracks: [
      ciTracks[0]!,
      { ...ciTracks[1]!, nodes: [{ name: 'unit', start: 96, end: 160 }, { name: 'integration (no end)', start: 125 }] },
      {
        label: 'deploy',
        nodes: [
          { name: 'staging', start: 265, end: 300 },
          { name: 'smoke (no end)', start: 300 },
          { name: 'canary (null end)', start: 315, end: null },
          { name: 'production', start: 330, end: 360 },
          { name: 'verify (no end)', start: 360 },
          { name: 'notify', start: 372, end: 382 },
          { name: 'cleanup (no end)', start: 385 },
        ],
      },
    ],
  },
  {
    title: 'Node without an end at the very end',
    // The open node starts at the latest time on the timeline: it has no length, so it shows at the minimum width.
    nodes: [
      { name: 'build', start: 0, end: 40 },
      { name: 'deploy', start: 40 },
    ],
  },
  {
    title: 'Highlight: time heat-map on load',
    // highlight = "heatmap". Shortest node green, longest red, linear in between across all tracks; overrides track
    // colours. Switch with the Highlight dropdown.
    highlight: 'heatmap',
    details: true,
    tracks: ciTracks,
  },
  {
    title: 'Highlight: heat-map with search and equal durations',
    // searchQuery = "1". Search still dims non-matches; in heat-map mode the match ring is blue
    // (--timeline-heatmap-match-ring). The second track has equal durations only, but the range is shared, so its nodes are mid-scale.
    highlight: 'heatmap',
    searchQuery: '1',
    tracks: [
      { label: 'mixed', nodes: generateSequential(30, 7) },
      { label: 'equal', nodes: [0, 12, 24, 36].map((start, index) => ({ name: `same-${index}`, start, end: start + 10 })) },
    ],
  },
  {
    title: 'Highlight: heat-map, all durations equal',
    // No longest node: every node counts as shortest (green).
    highlight: 'heatmap',
    nodes: [0, 12, 24].map((start, index) => ({ name: `same-${index}`, start, end: start + 10 })),
  },
  {
    title: 'Highlight: heat-map, 10,000 elements',
    // Heat is rendered on every node, so switching mode is CSS-only.
    highlight: 'heatmap',
    nodes: generateSequential(10_000, 4),
  },
  {
    title: 'Sort: by total duration on load',
    // sort = "duration". Tracks are ordered by the sum of their node durations: shortest on top, longest at the bottom
    // (test 199, build 120, deploy 105 here gives deploy, build, test). Ties keep the input order; selection and
    // search still use input indices. Switch back with the Sort dropdown.
    sort: 'duration',
    selectedNode: { track: 1, index: 1 },
    searchQuery: 'o',
    selectedTime: 150,
    details: true,
    tracks: ciTracks,
  },
  {
    title: 'Sort: empty track and ties',
    // Switch to "Sort by total duration": the empty track (0) goes on top; "tie-a" and "tie-b" (both 20) keep their
    // input order.
    tracks: [
      { label: 'long', subtitle: 'long (60)', nodes: [{ name: 'whole', start: 0, end: 60 }] },
      { label: 'tie-a', subtitle: 'tie-a (20)', nodes: [{ name: 'a1', start: 0, end: 10 }, { name: 'a2', start: 30, end: 40 }] },
      { label: 'empty', subtitle: 'empty (0)', nodes: [] },
      { label: 'tie-b', subtitle: 'tie-b (20)', nodes: [{ name: 'b', start: 20, end: 40 }] },
    ],
  },
  {
    title: 'Invalid track colour',
    // A colour with ";" could leak into other style properties: the element shows "Invalid data" and logs the details to the console.
    tracks: [{ color: 'red; display: none', nodes: [{ name: 'x', start: 0, end: 1 }] }],
  },
  {
    title: 'Details panel: nothing selected',
    // details attribute set. With nothing selected the panel shows total time, item count and the longest/shortest
    // item; clicking its name selects it. Click a node to show its name, times and metadata; click it again to clear.
    details: true,
    tracks: deploymentTracks,
  },
  {
    title: 'Details panel: summary with zoom',
    // zoom = 16. Clicking the longest/shortest name scrolls that item into view when it is outside the visible area.
    details: true,
    zoom: 16,
    tracks: generateTracks(5, 100),
  },
  {
    title: 'Details panel: epoch milliseconds',
    // Durations use timeUnit (0.001), not the clock formatTime.
    details: true,
    formatTime: formatUtcClock,
    timeUnit: 0.001,
    nodes: [
      { name: 'build', start: epochBase, end: epochBase + 2 * HOUR },
      { name: 'test', start: epochBase + 2.5 * HOUR, end: epochBase + 4 * HOUR },
      { name: 'deploy', start: epochBase + 5 * HOUR, end: epochBase + 5.5 * HOUR },
    ],
  },
  {
    title: 'Details panel: empty timeline',
    // No items: only total time and count.
    details: true,
    nodes: [],
  },
  {
    title: 'Details panel: selected on load',
    // selectedNode = {track: 0, index: 1}. Memory / Downloading has no metadata.
    details: true,
    selectedNode: { track: 0, index: 1 },
    tracks: deploymentTracks,
  },
  {
    title: 'Details panel: long and many entries',
    // Long keys and values wrap; many entries scroll inside the panel instead of stretching the timeline. Custom empty
    // text via the details-empty slot.
    details: true,
    detailsEmpty: 'Pick a step to inspect it',
    selectedNode: { track: 0, index: 0 },
    tracks: [
      {
        label: 'steps',
        nodes: [
          {
            name: 'a-step-with-a-very-long-name-that-has-to-wrap-in-the-panel',
            start: 0,
            end: 40,
            metadata: Object.fromEntries([
              ['a-very-long-metadata-key-without-any-spaces-at-all', 'value'],
              ['url', 'https://example.com/some/really/long/path/that/does/not/fit/in/the/panel?with=query&and=more'],
              ['multiline', 'first line\nsecond line'],
              ['html', '<b>escaped</b>'],
              ...Array.from({ length: 20 }, (_, index) => [`key-${index}`, `value-${index}`]),
            ]),
          },
          { name: 'empty metadata', start: 42, end: 60, metadata: {} },
        ],
      },
    ],
  },
  {
    title: 'Invalid metadata',
    // A non-string metadata value: the element shows "Invalid data" and logs the details to the console.
    details: true,
    nodes: [{ name: 'broken', start: 0, end: 10, metadata: { cpu: 4 as unknown as string } }],
  },
  {
    title: 'Composite: CI pipeline',
    // Tracks share time, ruler, zoom and scroll.
    tracks: [
      {
        label: 'build',
        nodes: [
          { name: 'checkout', start: 0, end: 8 },
          { name: 'compile', start: 8, end: 95 },
          { name: 'package', start: 95, end: 120 },
        ],
      },
      {
        label: 'test',
        nodes: [
          { name: 'unit', start: 96, end: 160 },
          { name: 'integration', start: 125, end: 260 },
        ],
      },
      {
        label: 'deploy',
        nodes: [
          { name: 'staging', start: 265, end: 300 },
          { name: 'smoke', start: 300, end: 318 },
          { name: 'production', start: 330, end: 382 },
        ],
      },
    ],
  },
  {
    title: 'Composite: track subtitles',
    // Optional subtitle above each bar; the third track has none. Long subtitles are truncated with an ellipsis.
    tracks: [
      {
        subtitle: 'VMs',
        nodes: [
          { name: 'Initialization', start: 0, end: 22 },
          { name: 'Downloading', start: 25, end: 65 },
        ],
      },
      {
        subtitle: 'Memory',
        nodes: [
          { name: 'Initialization', start: 7, end: 29 },
          { name: 'Downloading', start: 30, end: 65 },
        ],
      },
      { nodes: [{ name: 'no subtitle', start: 10, end: 50 }] },
      {
        subtitle: 'A very long subtitle that keeps going and going so it cannot fit on one line of the panel '.repeat(4),
        nodes: [{ name: 'tail', start: 40, end: 70 }],
      },
    ],
  },
  {
    title: 'Time cursor: pinned on load',
    // selectedTime = 130. Click another time on the ruler to move it; click the red line itself to release it.
    selectedTime: 130,
    tracks: [
      { label: 'build', nodes: [{ name: 'compile', start: 0, end: 95 }, { name: 'package', start: 95, end: 120 }] },
      { label: 'test', nodes: [{ name: 'unit', start: 96, end: 160 }, { name: 'integration', start: 165, end: 260 }] },
    ],
  },
  {
    title: 'Node selection: selected on load',
    // selectedNode = {track: 1, index: 1}. Hover highlights a node; click selects it; click the selected node to
    // unselect.
    selectedNode: { track: 1, index: 1 },
    tracks: [
      { label: 'build', nodes: [{ name: 'compile', start: 0, end: 95 }, { name: 'package', start: 95, end: 120 }] },
      // Unsorted on purpose: index refers to the input order, not the time order
      { label: 'test', nodes: [{ name: 'integration', start: 165, end: 260 }, { name: 'unit', start: 96, end: 160 }] },
    ],
  },
  {
    title: 'Search: query on load',
    // searchQuery = "init". Case-insensitive substring over node names in every track; matches get a ring, the rest
    // are dimmed. Clear the field to reset.
    searchQuery: 'init',
    selectedNode: { track: 1, index: 0 },
    tracks: [
      {
        subtitle: 'VMs',
        nodes: [
          { name: 'Initialization', start: 0, end: 22 },
          { name: 'Downloading', start: 25, end: 65 },
          { name: 'Finished', start: 66, end: 70 },
        ],
      },
      {
        subtitle: 'Memory',
        nodes: [
          { name: 'Initialization', start: 7, end: 29 },
          { name: 'Downloading', start: 30, end: 65 },
        ],
      },
    ],
  },
  {
    title: 'Search: hidden field, query from code',
    // hide-search + searchQuery = "load": for setups where another component owns the search field.
    hideSearch: true,
    searchQuery: 'load',
    tracks: [
      {
        nodes: [
          { name: 'Initialization', start: 0, end: 22 },
          { name: 'Downloading', start: 25, end: 65 },
          { name: 'Finished', start: 66, end: 70 },
        ],
      },
    ],
  },
  {
    title: 'Search: 10,000 elements',
    // Type e.g. "node-12" to mark 111 of 10,000 nodes; matches hidden by collisions show up when zoomed in.
    nodes: generateSequential(10_000, 3),
  },
  {
    title: 'Composite: different ranges and an empty track',
    // The second track starts late and ends early; the third is empty but keeps its row.
    tracks: [
      { label: 'long', nodes: [{ name: 'whole range', start: 0, end: 600 }] },
      { label: 'short', nodes: [{ name: 'middle', start: 250, end: 340 }] },
      { label: 'empty', nodes: [] },
    ],
  },
  {
    title: 'Composite: 5 tracks × 100 elements',
    tracks: generateTracks(5, 100),
  },
  {
    title: 'Basic example',
    nodes: [
      { name: 'foo', start: 0, end: 10 },
      { name: 'bar', start: 12, end: 14 },
      { name: 'hello', start: 16, end: 17 },
      { name: 'world', start: 18, end: 20 },
    ],
  },
  {
    title: 'Single element',
    // Fills the whole track.
    nodes: [{ name: 'only', start: 5, end: 42 }],
  },
  {
    title: 'Two elements on the sides',
    nodes: [
      { name: 'left', start: 0, end: 1 },
      { name: 'right', start: 99, end: 100 },
    ],
  },
  {
    title: 'Touching elements',
    // Each node ends where the next starts; separated by --timeline-gap (defaults to the track padding).
    nodes: [
      { name: 'a', start: 0, end: 3 },
      { name: 'b', start: 3, end: 6 },
      { name: 'c', start: 6, end: 9 },
      { name: 'd', start: 9, end: 12 },
    ],
  },
  {
    title: 'Zero-length (point) elements',
    // start === end; kept visible with min-width.
    nodes: [
      { name: 'p1', start: 0, end: 0 },
      { name: 'range', start: 10, end: 30 },
      { name: 'p2', start: 50, end: 50 },
      { name: 'p3', start: 100, end: 100 },
    ],
  },
  {
    title: 'Single point',
    // Zero span; falls back to span = 1.
    nodes: [{ name: 'point', start: 7, end: 7 }],
  },
  {
    title: 'Long names in narrow elements',
    // Labels are truncated with an ellipsis; full name in the tooltip.
    nodes: [
      { name: 'a-very-long-node-name-that-does-not-fit', start: 0, end: 2 },
      { name: 'another-extremely-verbose-label', start: 3, end: 4 },
      { name: 'wide enough for this label', start: 5, end: 20 },
    ],
  },
  {
    title: 'Epoch milliseconds',
    // Absolute values ~1.8e12 are normalized to offsets before reaching CSS; custom formatTime shows UTC clock time;
    // timeUnit 0.001 keeps ruler steps on round minutes.
    formatTime: formatUtcClock,
    timeUnit: 0.001,
    nodes: [
      { name: 'build', start: epochBase, end: epochBase + 2 * HOUR },
      { name: 'test', start: epochBase + 2.5 * HOUR, end: epochBase + 4 * HOUR },
      { name: 'deploy', start: epochBase + 5 * HOUR, end: epochBase + 5.5 * HOUR },
    ],
  },
  {
    title: 'Negative and fractional values',
    nodes: [
      { name: 'past', start: -10.5, end: -2.25 },
      { name: 'now', start: -0.5, end: 0.5 },
      { name: 'future', start: 3.75, end: 9 },
    ],
  },
  {
    title: 'Unsorted input',
    // Sorted by start before rendering (DOM order = time order).
    nodes: [
      { name: 'third', start: 20, end: 30 },
      { name: 'first', start: 0, end: 5 },
      { name: 'second', start: 8, end: 15 },
    ],
  },
  {
    title: 'Overlapping elements (known limitation)',
    // Single lane only: the narrower of two overlapping nodes is hidden.
    nodes: [
      { name: 'outer', start: 0, end: 20 },
      { name: 'inner', start: 5, end: 10 },
      { name: 'tail', start: 15, end: 25 },
    ],
  },
  {
    title: 'Empty',
    nodes: [],
  },
  {
    title: '100 elements',
    nodes: generateSequential(100, 1),
  },
  {
    title: '10,000 elements',
    // Most nodes are sub-pixel and overlap at min-width; labels hidden by a container query.
    nodes: generateSequential(10_000, 2),
  },
  {
    title: 'Custom theme via CSS variables',
    hostStyle:
      '--timeline-height: 48px; --timeline-node-bg: #e8590c; --timeline-node-fg: #fff; ' +
      '--timeline-track-bg: #fff4e6; --timeline-track-border: #ffc078; --timeline-node-radius: 10px; ' +
      '--timeline-font: 14px/1 Georgia, serif;',
    nodes: [
      { name: 'design', start: 0, end: 4 },
      { name: 'build', start: 5, end: 12 },
      { name: 'ship', start: 13, end: 15 },
    ],
  },
  {
    title: 'Dark scheme',
    hostStyle: 'color-scheme: dark;',
    nodes: [
      { name: 'foo', start: 0, end: 10 },
      { name: 'bar', start: 12, end: 14 },
      { name: 'hello', start: 16, end: 17 },
      { name: 'world', start: 18, end: 20 },
    ],
  },
  {
    title: 'Invalid input',
    // end < start: the element shows "Invalid data" and logs the details to the console.
    nodes: [{ name: 'broken', start: 10, end: 2 }],
  },
];
