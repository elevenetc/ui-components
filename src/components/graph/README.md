# graph

`<graph-view>`: a graph diagram whose grouping is logical, not algorithmic. You place groups on a coarse grid, and the
component stacks their nodes, routes the edges and handles zoom and pan.

Input comes in two parts:

| Property | What                                                 | Changes            |
|----------|------------------------------------------------------|--------------------|
| `spec`   | Template: groups, grid cells, nodes, edges, metrics  | Once per graph type |
| `data`   | One run: node/edge states, labels, badges, tooltips  | Every run          |

```ts
import { defineGraphElement } from 'graph-timeline/graph';

defineGraphElement();
const graph = document.createElement('graph-view');
graph.spec = {
  groups: [
    { id: 'checkout', title: 'Shop: checkout', col: 0, row: 0, nodes: ['order_placed'] },
    {
      id: 'payment',
      title: 'Payments',
      col: 1,
      row: 1,
      nodes: [
        { id: 'payment_requested', badge: { text: 'P', color: '#5b8def' } },
        'charge_captured',
        { id: 'saved_card_used', col: 1, row: -1 }, // one column right, one row above the anchor
      ],
    },
  ],
  edges: [
    { from: 'order_placed', to: 'payment_requested', label: 'new card' },
    { from: 'order_placed', to: 'saved_card_used', style: 'dashed' },
    { from: 'payment_requested', to: 'charge_captured' },
  ],
};
graph.data = {
  missing: 'dim', // nodes without data are dimmed: the path not taken
  nodes: { order_placed: { state: 'success' }, payment_requested: { state: 'error', tooltip: '41s, p50 3s' } },
  edges: { 'order_placed->payment_requested': { state: 'error', label: '41s · 3s' } },
};
document.body.append(graph);
graph.fit();
```

## Layout rules

- A group's `col`/`row` is the grid cell of its first node. Fractions and negative values are allowed; the diagram is
  shifted to start at `padding`.
- Nodes stack downwards. A node's own `col`/`row` is relative to the group anchor, and the nodes after it continue
  below it.
- The group title sits in the row gap above the group's top node, so keep the cell above a group free.
- Overlapping nodes, unknown edge endpoints, duplicate ids and self-loops are rejected; the console error names the offenders.
- Edges are orthogonal and may cross nodes (no obstacle avoidance):

| Target                    | Route                                                             | Label                   |
|---------------------------|-------------------------------------------------------------------|-------------------------|
| Below, same column        | Straight down                                                     | Beside the line         |
| Above, same column        | Loop through the right gutter (never overlaps a down edge)        | Rotated, along the loop |
| Right, same row           | Straight right                                                    | Centred on the line     |
| Right, other row          | Bend in the gutter right after the source                         | Rotated, along the bend |
| Left                      | Vertically out of the source, horizontally into its right side    | Beside the first segment |

## API

| Member                             | Description                                                                 |
|------------------------------------|-----------------------------------------------------------------------------|
| `spec`                             | `GraphSpec`: `{ groups, edges?, metrics? }`                                 |
| `data`                             | `GraphData`: `{ nodes?, edges?, missing?: 'show' \| 'dim' }`, keyed by node id and edge id (default `"from->to"`). Unknown ids are ignored |
| `zoom`, `zoomIn()`, `zoomOut()`    | Scale, 0.1–4, ×1.25 steps. Ctrl/cmd + wheel (and trackpad pinch) zooms at the pointer |
| `fit()`                            | Shrinks to fit the viewport (never above 1). Called before layout, it runs on the first resize |
| `searchQuery`                      | Text of the search field (default `''`). Setting it updates the field and the matches |
| `searchMatches`                    | `{ nodes, edges }`: ids of nodes whose label (or id, without a label) contains the trimmed query, case-insensitive, and of edges between two matches. Empty when blank |
| `searchchange` event               | `detail: { query, matches }` (`GraphSearchEventDetail`). Fired when the user types in the search field. Not in `HTMLElementEventMap`, since the timeline types the same name |
| `hideSearch` (`hide-search` attribute) | Hides the search field, e.g. when another component owns the search and sets `searchQuery` |
| `selectedNode`                     | Node id or `null`. Kept across `spec` updates while the node exists. An unknown id throws |
| `nodeselect` event                 | `detail: { node: string \| null }` (`GraphNodeSelectEventDetail`). Fired when a click selects or unselects a node. Not in `HTMLElementEventMap`, since the timeline types the same name |
| `highlight`                        | `'default'` or `'heatmap'`. Node colouring, also picked in the Highlight dropdown. See [Highlight](#highlight) |
| `highlightchange` event            | `detail: { highlight }` (`GraphHighlightEventDetail`). Fired when the user picks a mode in the dropdown |
| `hideHighlight` (`hide-highlight` attribute) | Hides the Highlight dropdown, e.g. when another component owns it and sets `highlight` |

- Node states: `success`, `info`, `warning`, `error`, `muted`. Edge states: `success`, `error`, `muted`.
- Node colour: `color` (any CSS colour) on a group fills its nodes, like a timeline track colour; a node's own `color`
  overrides it. A state replaces the colour, except `muted`, which keeps it and fades the node out
  (`--graph-muted-opacity`), like the timeline's pending nodes. A blank colour, or one containing `;`, `{` or `}`, is invalid data.
- `data.nodes[id].duration` (non-negative, any unit) feeds the heat-map highlight.
- A muted node (muted group, `state: 'muted'`, or missing with `missing: 'dim'`) mutes its edges, unless the edge has
  its own state.
- Metrics (px, in `spec.metrics`): `nodeWidth` 180, `nodeHeight` 34 (a timeline node's height), `colGap` 80, `rowGap` 32, `padding` 24,
  `titleHeight` 28.
- Drag with the mouse to pan; touch pans natively. Scrollbars are hidden: wheel and trackpad scroll too.

### Header

A header row sits above the diagram: the `title` slot on the left; the search field, Highlight dropdown and zoom
controls on the right, like the timeline.

```html
<graph-view><h2 slot="title">Order flow</h2></graph-view>
```

### Search

Matching nodes get a ring (`--graph-node-match-ring`); other nodes, and edges not between two matches, fade out
(`--graph-dimmed-opacity`). Matches survive `spec` and `data` updates (they are recomputed).

### Node selection

| Action                     | Result                                                            |
|----------------------------|-------------------------------------------------------------------|
| Hover a node               | Coloured nodes get a lighter fill, others a faint ring            |
| Click a node               | Selected (inset ring; coloured nodes get a darker fill); any other node is unselected |
| Click the selected node    | Unselected                                                        |
| Drag (pan)                 | No selection change: a press that moves more than 4 px is a pan   |

### Highlight

| Mode          | Colouring                                                                                       |
|---------------|-------------------------------------------------------------------------------------------------|
| Default       | States, node/group `color`, or the theme                                                        |
| Time heat-map | Nodes with a `data` `duration`, linear between the shortest (`--graph-heatmap-cold`, green), `--graph-heatmap-mid` (orange) and the longest (`--graph-heatmap-hot`, red). Overrides colours and states; muted nodes keep the heat and fade out. Nodes without a duration keep their default colouring. When all durations are equal, every node is cold |

The heat is rendered up front, so switching modes is CSS-only. In heat-map mode search matches use
`--graph-heatmap-match-ring` (blue).

Invalid `spec` or `data` is not thrown: the diagram is replaced with an "Invalid data" notice, search, dropdowns and zoom are disabled, the detailed error is
logged with `console.error`, and the previous state is kept. A later valid value removes the notice. Other invalid
properties (`selectedNode`, `highlight`, `searchQuery`) throw.

## Theming

Colours use `light-dark()`; the host sets `color-scheme: light dark`, so it follows the OS. To follow a page
theme switch instead, set `graph-view { color-scheme: inherit; }` and put `color-scheme` on the page root.

Set these CSS variables on the host:
- Frame: `--graph-bg`, `--graph-border`, `--graph-radius`, `--graph-height` (diagram area below the header; default: the diagram's natural height), `--graph-max-height`. Zoom never resizes the viewport
- Nodes (defaults match timeline nodes): `--graph-node-bg`, `--graph-node-fg`, `--graph-node-border`,
  `--graph-node-radius`, `--graph-node-font`, `--graph-font` (controls), `--graph-node-colored-fg` (text on coloured
  nodes), `--graph-node-selected-ring`, `--graph-node-selected-ring-width`
- States: `--graph-{success,info,warning,error}-{bg,border}`, `--graph-muted-opacity` (muted nodes, edges, labels and
  group titles)
- Edges: `--graph-edge`, `--graph-edge-width`, `--graph-edge-{success,error}`, `--graph-edge-label-font`,
  `--graph-edge-label-fg`
- Group titles (styled like timeline track subtitles) and badges: `--graph-title-font`, `--graph-title-fg`, `--graph-badge-size`, `--graph-badge-bg`,
  `--graph-badge-fg` (a badge `color` overrides `--graph-badge-bg`)
- Header: `--graph-header-padding`, `--graph-heading-font`, `--graph-heading-fg` (slotted title)
- Controls: `--graph-control-size`, `--graph-control-fg` (zoom buttons, dropdown text, placeholder), `--graph-accent`
- Search: `--graph-search-width`, `--graph-search-bg`, `--graph-search-fg`, `--graph-search-border`,
  `--graph-node-match-ring`, `--graph-dimmed-opacity`, `--graph-select-width` (Highlight dropdown)
- Heat-map: `--graph-heatmap-cold`, `--graph-heatmap-mid`, `--graph-heatmap-hot`, `--graph-heatmap-match-ring`

## Files

| File         | Role                                                                   |
|--------------|------------------------------------------------------------------------|
| `model.ts`   | `layoutGraph` (grid → px, validation), `applyGraphData` (run overlay)   |
| `routing.ts` | Edge routes, label anchors, rounded SVG paths, arrowheads              |
| `render.ts`  | Layout → HTML string: SVG edges, HTML nodes, labels and titles          |
| `zoom.ts`    | Zoom limits, fit and wheel zoom factor                                 |
| `search.ts`  | Node and edge matches for a query                                      |
| `selection.ts` | Selection toggle, keeping it across specs, click vs pan              |
| `element.ts` | Custom element: shell, state, zoom, pan, search                        |
| `style.css`  | All styling                                                            |
