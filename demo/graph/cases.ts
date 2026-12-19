import type { GraphData, GraphSpec } from '../../src/components/graph/index.ts';

export interface DemoCase {
  title: string;
  note?: string;
  spec: GraphSpec;
  data?: GraphData;
  /** Inline style applied to the host, e.g. theme variable overrides. */
  hostStyle?: string;
  fit?: boolean;
  /** Search field text on load. */
  searchQuery?: string;
  hideSearch?: boolean;
  /** Selected node on load. */
  selectedNode?: string;
  highlight?: 'default' | 'heatmap';
}

const SHOP = { text: 'S', color: '#5cb85c' };
const PAYMENTS = { text: 'P', color: '#5b8def' };
const WAREHOUSE = { text: 'W', color: '#8a6cf0' };
const CARRIER = { text: 'C', color: '#e5534b' };

// Shape of a real pipeline: offset node, muted alternative group, back-left edge, groups at different heights
const orderSpec: GraphSpec = {
  groups: [
    {
      id: 'checkout',
      title: 'Shop: checkout',
      col: 0,
      row: 0,
      nodes: [
        { id: 'order_placed', label: 'order placed' },
        { id: 'address_corrected', badge: SHOP },
      ],
    },
    {
      id: 'payment',
      title: 'Payments: charge',
      col: 1,
      row: 1,
      nodes: [
        { id: 'payment_requested', badge: PAYMENTS },
        { id: 'fraud_check_started', badge: PAYMENTS },
        { id: 'fraud_check_passed', badge: PAYMENTS },
        { id: 'charge_started', badge: PAYMENTS },
        { id: 'charge_captured', badge: PAYMENTS },
        { id: 'saved_card_used', badge: PAYMENTS, col: 1, row: -1 },
      ],
    },
    {
      id: 'picking',
      title: 'Warehouse: picking',
      col: 3,
      row: 5,
      nodes: [
        { id: 'pick_list_created', badge: WAREHOUSE },
        { id: 'items_reserved', badge: WAREHOUSE },
        { id: 'items_picked', badge: WAREHOUSE },
      ],
    },
    {
      id: 'packing',
      title: 'Warehouse: packing',
      col: 4,
      row: 0,
      nodes: [
        'box_selected',
        'items_scanned',
        'label_printing',
        'label_printed',
        'weighing_started',
        'weight_verified',
        'parcel_sealing',
        'parcel_sealed',
      ].map((id) => ({ id, badge: WAREHOUSE })),
    },
    {
      id: 'delivery',
      title: 'Carrier: delivery',
      col: 5.85,
      row: 4,
      nodes: [
        { id: 'pickup_scheduled', badge: CARRIER },
        { id: 'picked_up', badge: CARRIER },
        { id: 'in_transit', badge: CARRIER },
        { id: 'delivered', badge: CARRIER },
      ],
    },
    {
      id: 'feedback',
      title: 'Shop: follow-up',
      col: 6.85,
      row: 4,
      nodes: [
        { id: 'review_requested', badge: SHOP },
        { id: 'review_received', badge: SHOP },
      ],
    },
    {
      id: 'backorder',
      title: 'Backorder',
      col: 1,
      row: 9,
      muted: true,
      nodes: [
        { id: 'supplier_ordered', badge: PAYMENTS },
        { id: 'stock_received', badge: WAREHOUSE, col: 1, row: 0 },
      ],
    },
  ],
  edges: [
    { from: 'order_placed', to: 'address_corrected', label: 'if corrected', style: 'dashed' },
    { from: 'order_placed', to: 'payment_requested', label: 'new card' },
    { from: 'order_placed', to: 'saved_card_used', label: 'saved card', style: 'dashed' },
    { from: 'order_placed', to: 'supplier_ordered', label: 'out of stock', style: 'dashed' },
    { from: 'saved_card_used', to: 'fraud_check_started', style: 'dashed' },
    { from: 'payment_requested', to: 'fraud_check_started' },
    { from: 'fraud_check_started', to: 'fraud_check_passed' },
    { from: 'fraud_check_passed', to: 'charge_started' },
    { from: 'charge_started', to: 'charge_captured' },
    { from: 'charge_captured', to: 'pick_list_created' },
    { from: 'supplier_ordered', to: 'stock_received', style: 'dashed' },
    { from: 'stock_received', to: 'items_reserved', style: 'dashed' },
    { from: 'pick_list_created', to: 'items_reserved' },
    { from: 'items_reserved', to: 'items_picked' },
    { from: 'items_picked', to: 'box_selected' },
    { from: 'box_selected', to: 'items_scanned' },
    { from: 'items_scanned', to: 'label_printing' },
    { from: 'label_printing', to: 'label_printed' },
    { from: 'label_printed', to: 'weighing_started' },
    { from: 'weighing_started', to: 'weight_verified' },
    { from: 'weight_verified', to: 'parcel_sealing' },
    { from: 'parcel_sealing', to: 'parcel_sealed' },
    { from: 'parcel_sealed', to: 'pickup_scheduled' },
    { from: 'pickup_scheduled', to: 'picked_up' },
    { from: 'picked_up', to: 'in_transit' },
    { from: 'in_transit', to: 'delivered' },
    { from: 'delivered', to: 'review_requested', label: 'after 3 days' },
    { from: 'review_requested', to: 'review_received' },
  ],
};

const success = { state: 'success' } as const;
const info = { state: 'info' } as const;

const orderRun: GraphData = {
  missing: 'dim',
  nodes: {
    order_placed: success,
    payment_requested: success,
    fraud_check_started: info,
    fraud_check_passed: info,
    charge_started: success,
    charge_captured: info,
    pick_list_created: info,
    items_reserved: success,
    items_picked: { state: 'error', tooltip: 'items_picked: 41 min (p50 3 min)' },
    box_selected: success,
    items_scanned: success,
    label_printing: success,
    label_printed: info,
    weighing_started: success,
    weight_verified: info,
    parcel_sealing: success,
    parcel_sealed: info,
    pickup_scheduled: info,
    picked_up: success,
    in_transit: { state: 'error', tooltip: 'in_transit: 48 h (p50 5 h)' },
    delivered: info,
    review_requested: success,
    review_received: success,
  },
  edges: {
    'order_placed->payment_requested': { state: 'success', label: 'new card · 0.3s' },
    'payment_requested->fraud_check_started': { state: 'success', label: '1.1s · 1.0s' },
    'fraud_check_started->fraud_check_passed': { state: 'success', label: '4.2s · 4.0s' },
    'fraud_check_passed->charge_started': { state: 'success', label: '0.2s · 0.2s' },
    'charge_started->charge_captured': { state: 'success', label: '6.5s · 5.0s' },
    'charge_captured->pick_list_created': { state: 'success', label: '28s · 25s' },
    'pick_list_created->items_reserved': { state: 'success', label: '0.3s · 0.3s' },
    'items_reserved->items_picked': { state: 'error', label: '41m · 3m' },
    'items_picked->box_selected': { state: 'success', label: '0.8m · 0.9m' },
    'box_selected->items_scanned': { state: 'success', label: '3.0m · 3.4m' },
    'items_scanned->label_printing': { state: 'success', label: '0.1m · 0.1m' },
    'label_printing->label_printed': { state: 'success', label: '1.2m · 1.1m' },
    'label_printed->weighing_started': { state: 'success', label: '0.1m · 0.1m' },
    'weighing_started->weight_verified': { state: 'success', label: '2.1m · 2.0m' },
    'weight_verified->parcel_sealing': { state: 'success', label: '0.1m · 0.1m' },
    'parcel_sealing->parcel_sealed': { state: 'success', label: '14m · 12m' },
    'parcel_sealed->pickup_scheduled': { state: 'success', label: '1.5h · 1.4h' },
    'pickup_scheduled->picked_up': { state: 'success', label: '2.2h · 2.5h' },
    'picked_up->in_transit': { state: 'error', label: '48h · 5h' },
    'in_transit->delivered': { state: 'success', label: '0.6h · 0.5h' },
    'review_requested->review_received': { state: 'success', label: '35h · 40h' },
  },
};

// One source/target pair per case the router distinguishes, laid out 3 pairs per row
const ROUTES: [title: string, from: [number, number], to: [number, number]][] = [
  ['down', [0, 0], [0, 1]],
  ['up, same column', [0, 1], [0, 0]],
  ['right, same row', [0, 0], [1, 0]],
  ['right, below', [0, 0], [1, 1]],
  ['right, above', [0, 1], [1, 0]],
  ['left, same row', [1, 0], [0, 0]],
  ['left, below', [1, 0], [0, 1]],
  ['left, above', [1, 1], [0, 0]],
  ['fractional cell', [0, 0], [1.3, 0.6]],
];

const routingSpec: GraphSpec = {
  metrics: { nodeWidth: 110, nodeHeight: 36 },
  groups: ROUTES.map(([title, [fromCol, fromRow], [toCol, toRow]], index) => ({
    id: title,
    title,
    col: (index % 3) * 2.6,
    row: Math.floor(index / 3) * 2.6,
    nodes: [
      { id: `${title}: from`, label: 'from', col: fromCol, row: fromRow },
      { id: `${title}: to`, label: 'to', col: toCol, row: toRow },
    ],
  })),
  edges: ROUTES.map(([title]) => ({ from: `${title}: from`, to: `${title}: to`, label: 'label' })),
};

function generateLarge(groups: number, perGroup: number): GraphSpec {
  const spec = {
    groups: Array.from({ length: groups }, (_, g) => ({
      id: `group-${g}`,
      title: `Group ${g}`,
      col: g,
      row: g % 3,
      nodes: Array.from({ length: perGroup }, (_, n) => `g${g}-n${n}`),
    })),
    edges: [] as { from: string; to: string; label?: string }[],
  };
  spec.groups.forEach((group, g) => {
    group.nodes.slice(1).forEach((id, n) => spec.edges.push({ from: group.nodes[n]!, to: id, label: `${n}s` }));
    const next = spec.groups[g + 1];
    if (next) spec.edges.push({ from: group.nodes.at(-1)!, to: next.nodes[0]! });
  });
  return spec;
}

export const demoCases: DemoCase[] = [
  {
    title: 'Order fulfilment (run overlay)',
    note: 'Spec holds the layout; data holds one run. Nodes without data are dimmed (missing: "dim"). Fit on load; ctrl/cmd + wheel zooms, drag pans.',
    spec: orderSpec,
    data: orderRun,
    hostStyle: '--graph-height: 460px',
    fit: true,
  },
  {
    title: 'Same spec, no data',
    note: 'The bare template. The Backorder group stays muted because the spec says so.',
    spec: orderSpec,
    hostStyle: '--graph-height: 420px',
  },
  {
    title: 'Search',
    note: 'Matches the node label, case-insensitive. Matches get a ring; other nodes, and edges not between two matches, fade out.',
    spec: orderSpec,
    data: orderRun,
    hostStyle: '--graph-height: 360px',
    fit: true,
    searchQuery: 'label',
  },
  {
    title: 'Search hidden (hide-search)',
    note: 'For setups where another component drives searchQuery. Title and zoom controls stay.',
    spec: {
      groups: [{ id: 'g', title: 'Group', col: 0, row: 0, nodes: ['first', 'second'] }],
      edges: [{ from: 'first', to: 'second' }],
    },
    hideSearch: true,
  },
  {
    title: 'Node colours and selection',
    note: 'color on a group fills its nodes, like a timeline track colour; a node colour overrides it. A state (error, warning, ...) replaces the colour; muted keeps it and fades out. Click a node to select it (ring, darker fill), click again to unselect; selectedNode = "compile" on load.',
    spec: {
      groups: [
        { id: 'build', title: 'Build', col: 0, row: 0, color: '#5b8def', nodes: ['checkout', 'compile', { id: 'lint', color: '#8a6cf0' }] },
        { id: 'deploy', title: 'Deploy', col: 1, row: 1, color: 'light-dark(#0c8599, #15aabf)', nodes: ['staging', 'smoke_tests', 'production'] },
      ],
      edges: [
        { from: 'checkout', to: 'compile' },
        { from: 'compile', to: 'lint' },
        { from: 'lint', to: 'staging' },
        { from: 'staging', to: 'smoke_tests' },
        { from: 'smoke_tests', to: 'production' },
      ],
    },
    data: {
      missing: 'dim',
      nodes: { checkout: {}, compile: {}, lint: {}, staging: {}, smoke_tests: { state: 'error' } },
    },
    selectedNode: 'compile',
  },
  {
    title: 'Highlight: time heat-map on load',
    note: 'data.nodes[id].duration colours by duration across the graph: shortest green, longest red. Muted nodes (no data) keep their heat and fade out; nodes without a duration keep their colour. Switch modes in the dropdown.',
    spec: {
      groups: [
        { id: 'build', title: 'Build', col: 0, row: 0, color: '#5b8def', nodes: ['checkout', 'compile', 'lint', 'no_duration'] },
        { id: 'deploy', title: 'Deploy', col: 1, row: 1, color: '#0c8599', nodes: ['staging', 'smoke_tests', 'production'] },
      ],
      edges: [
        { from: 'checkout', to: 'compile' },
        { from: 'compile', to: 'lint' },
        { from: 'lint', to: 'no_duration' },
        { from: 'no_duration', to: 'staging' },
        { from: 'staging', to: 'smoke_tests' },
        { from: 'smoke_tests', to: 'production' },
      ],
    },
    data: {
      missing: 'dim',
      nodes: {
        checkout: { duration: 8 },
        compile: { duration: 87 },
        lint: { duration: 30 },
        no_duration: {},
        staging: { duration: 45 },
        smoke_tests: { duration: 60, state: 'error' },
      },
    },
    highlight: 'heatmap',
  },
  {
    title: 'Invalid: node colour',
    spec: { groups: [{ id: 'g', col: 0, row: 0, color: 'red; top: 0', nodes: ['a'] }] },
  },
  {
    title: 'Routing in every direction',
    note: 'Right: bend in the gutter after the source, label along the bend. Left: vertical out, horizontal in. Up in the same column: loop through the right gutter, so it never overlaps a down edge.',
    spec: routingSpec,
  },
  {
    title: 'States, badges, dashed and muted edges',
    spec: {
      groups: [
        {
          id: 'states',
          title: 'Node states',
          col: 0,
          row: 0,
          nodes: [
            { id: 'default', badge: 'D' },
            { id: 'success', badge: { text: 'OK', color: '#2f7d46' } },
            { id: 'info', badge: 'I' },
            { id: 'warning', badge: { text: '!', color: '#b7791f' } },
            { id: 'error', badge: { text: 'E', color: '#c92a2a' } },
            { id: 'muted', badge: 'M' },
          ],
        },
        {
          id: 'edges',
          title: 'Edge states',
          col: 1.5,
          row: 0,
          nodes: ['e-default', 'e-success', 'e-error', 'e-dashed', 'e-muted', 'e-end'],
        },
      ],
      edges: [
        { from: 'e-default', to: 'e-success', label: 'default' },
        { from: 'e-success', to: 'e-error', label: 'success' },
        { from: 'e-error', to: 'e-dashed', label: 'error' },
        { from: 'e-dashed', to: 'e-muted', label: 'dashed (spec)', style: 'dashed' },
        { from: 'e-muted', to: 'e-end', label: 'muted' },
      ],
    },
    data: {
      nodes: {
        success: { state: 'success' },
        info: { state: 'info' },
        warning: { state: 'warning' },
        error: { state: 'error', tooltip: 'Custom tooltip' },
        muted: { state: 'muted' },
      },
      edges: {
        'e-success->e-error': { state: 'success' },
        'e-error->e-dashed': { state: 'error' },
        'e-muted->e-end': { state: 'muted' },
      },
    },
  },
  {
    title: 'Long labels and custom metrics',
    note: 'Labels are truncated with an ellipsis; full text in the tooltip. Metrics: narrow nodes, wide gaps.',
    spec: {
      metrics: { nodeWidth: 120, nodeHeight: 32, colGap: 140, rowGap: 40 },
      groups: [
        {
          id: 'a',
          title: 'A group title longer than its nodes',
          col: 0,
          row: 0,
          nodes: ['a-very-long-node-name-that-does-not-fit', 'short'],
        },
        { id: 'b', title: 'B', col: 1, row: 1, nodes: ['another-long-node-name'] },
      ],
      edges: [
        { from: 'a-very-long-node-name-that-does-not-fit', to: 'another-long-node-name', label: 'a long edge label here' },
        { from: 'a-very-long-node-name-that-does-not-fit', to: 'short' },
      ],
    },
  },
  {
    title: 'Theme overrides',
    note: 'Every colour and size is a --graph-* CSS variable.',
    hostStyle:
      '--graph-bg: #10141a; --graph-node-bg: #1b2230; --graph-node-fg: #dfe6ee; --graph-node-border: #3a4a60; ' +
      '--graph-title-fg: #dfe6ee; --graph-edge: #6d7f99; --graph-edge-label-fg: #9fb0c6; --graph-node-radius: 4px; color-scheme: dark',
    spec: {
      groups: [
        { id: 'x', title: 'Build', col: 0, row: 0, nodes: ['checkout', 'compile'] },
        { id: 'y', title: 'Deploy', col: 1, row: 1, nodes: ['staging', 'production'] },
      ],
      edges: [
        { from: 'checkout', to: 'compile', label: '8s' },
        { from: 'compile', to: 'staging', label: '87s' },
        { from: 'staging', to: 'production', label: '35s' },
      ],
    },
    data: { nodes: { checkout: { state: 'success' }, compile: { state: 'success' }, staging: { state: 'warning' } } },
  },
  {
    title: 'Empty spec',
    spec: { groups: [] },
  },
  {
    title: 'Group without nodes and without title',
    spec: {
      groups: [
        { id: 'empty', title: 'Empty group', col: 0, row: 0, nodes: [] },
        { id: 'untitled', col: 0, row: 0, nodes: ['no title above me'] },
      ],
    },
  },
  {
    title: 'Large: 20 groups × 12 nodes',
    note: 'Fit on load.',
    spec: generateLarge(20, 12),
    hostStyle: '--graph-height: 260px',
    fit: true,
  },
  {
    title: 'Invalid: overlapping nodes',
    note: 'Hand-written configs fail loudly with the names of both nodes.',
    spec: {
      groups: [
        { id: 'a', col: 0, row: 0, nodes: ['first'] },
        { id: 'b', col: 0, row: 0, nodes: ['second'] },
      ],
    },
  },
  {
    title: 'Invalid: edge to an unknown node',
    spec: { groups: [{ id: 'a', col: 0, row: 0, nodes: ['only'] }], edges: [{ from: 'only', to: 'typo' }] },
  },
];
