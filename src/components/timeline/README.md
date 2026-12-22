# timeline

`<timeline-view>`: one or more horizontal bars of time ranges on a shared time axis, with a ruler, zoom and scroll.

```ts
import { defineTimelineElement } from 'graph-timeline/timeline';

defineTimelineElement();
const timeline = document.createElement('timeline-view');
timeline.tracks = [
  { label: 'build', nodes: [{ name: 'compile', start: 0, end: 95 }] },
  { label: 'test', nodes: [{ name: 'unit', start: 96, end: 160 }] },
];
document.body.append(timeline);
```

## API

| Member                       | Description                                                                              |
|------------------------------|------------------------------------------------------------------------------------------|
| `tracks`                     | `{ label?, subtitle?, color?, nodes: { name, start, end?, metadata? }[] }[]`. Stacked bars sharing time, ruler, zoom and scroll. `subtitle` is a visible heading above the bar, with the track's total node duration on its right; `label` is the accessible name (defaults to `subtitle`); `color` is a CSS colour for the track's nodes (default `--timeline-node-bg`) |
| `nodes`                      | Shorthand for a single track                                                             |
| `formatTime(offset, value)`  | Node start/end and ruler labels. The default treats values as seconds (`m:ss`)          |
| `timeUnit`                   | Seconds per value unit (default `1`; `0.001` for ms), so ruler steps are round durations |
| `zoom`, `zoomIn()`, `zoomOut()` | Content width multiplier (×2 steps, capped at 8M px content)                          |
| `fit()`                         | Resets zoom to 1: the whole timeline fits the viewport. The Fit button calls it       |
| `selectedTime`               | Absolute pinned time or `null`. Setting a number pins the time cursor there             |
| `timeselect` event           | `detail: { time: number \| null }`. Fired when a press pins, a press or drag moves, or a click releases the cursor |
| `selectedNode`               | `{ track, index }` (position in `tracks[track].nodes`) or `null`. Kept across data updates while the position exists |
| `nodeselect` event           | `detail: { node: { track, index } \| null }`. Fired when a click selects or unselects a node, a summary item name selects one, or the details × button unselects it |
| `details` (attribute/property) | Shows the details panel on the right (default off). See [Details panel](#details-panel) |
| `searchQuery`                | Text of the search field (default `''`). Setting it updates the field and the matches   |
| `searchMatches`              | `{ track, index }[]` of nodes matching `searchQuery`, in track then input order; `[]` when blank |
| `searchchange` event         | `detail: { query, matches }`. Fired when the user types in the search field              |
| `hideSearch` (`hide-search` attribute) | Hides the search field, e.g. when another component owns the search and sets `searchQuery` |
| `highlight`                  | `'default'` or `'heatmap'`. Node colouring, also picked in the Highlight dropdown. See [Highlight](#highlight) |
| `highlightchange` event      | `detail: { highlight }`. Fired when the user picks a mode in the dropdown                |
| `hideHighlight` (`hide-highlight` attribute) | Hides the Highlight dropdown, e.g. when another component owns it and sets `highlight` |
| `sort`                       | `'time'` or `'duration'`. Track order, also picked in the Sort dropdown. See [Sort](#sort) |
| `sortchange` event           | `detail: { sort }`. Fired when the user picks an order in the dropdown                   |
| `hideSort` (`hide-sort` attribute) | Hides the Sort dropdown, e.g. when another component owns it and sets `sort`       |

### Times

Each node shows its name with the start time under it on the left and the end time on the right. When the two
times don't fit side by side, both are hidden; the tooltip always has name and times.

The ruler shows regular ticks at a round step (1-2-5 below a second, 1/2/5/10/15/30 s, minutes and hours, then days),
at least 80 px apart at the current width and zoom. Ticks count from the earliest start (`offset`). Only the visible
range ± one viewport is rendered, so deep zoom stays cheap.

### Nodes without an end

`end` is optional: a node that started but has no end event yet (`end` missing or `null`) is *open*. It is drawn
with a gradient: solid up to `--timeline-node-open-solid` of its width, then fading to `--timeline-node-open-fade` of
its colour at the right edge.

| Aspect      | Open node                                                                                     |
|-------------|-----------------------------------------------------------------------------------------------|
| Drawn end   | Start of the next node of its track that starts later: it fades out right before it. With none, the end of the timeline: then the timeline runs past the latest known start or end by 10% of its range (`OPEN_TAIL`), so an open node that starts last still has a length |
| Durations   | Counted up to that drawn end, but never into the tail: heat-map, track total, Sort, summary (`nodeEnds`, `itemDuration`) |
| Times       | End time on the node is blank; tooltip and details panel show "no end", the details duration is prefixed with `≥` |

Nodes sharing the open node's start don't end it. Nodes that started earlier and are still running don't either: they
overlap it like any other overlapping nodes.

### Time cursor

A vertical line across all bars and the ruler. Only the ruler reacts to the pointer; the bars don't.

| State  | Behaviour                                                                 |
|--------|---------------------------------------------------------------------------|
| Free   | Follows the pointer over the ruler, hidden when the pointer leaves it     |
| Pinned | A press on the ruler pins it. It stays put on hover, scroll and zoom       |
| Move   | A press on another time on the ruler moves the pin there                    |
| Drag   | Holding the button down after pressing the ruler or the pinned line drags the pin; it follows the pointer even off the ruler |
| Release | A click (no drag) on the pinned line itself (anywhere along it) releases it: it follows the pointer again |

While pinned, nodes that start after the pinned time are dimmed (`--timeline-node-pending-opacity`): they haven't
happened yet. A node running at that time counts as happened. The hover cursor dims nothing.

### Node selection

| Action                     | Result                                  |
|----------------------------|-----------------------------------------|
| Hover a node               | Highlighted (`--timeline-node-hover-bg`) |
| Click a node               | Selected; any other node is unselected  |
| Click the selected node    | Unselected                              |

`index` refers to the input order of `nodes`, not the time order. Nodes hidden by collisions can't be clicked; zoom in.

### Search

A search field sits left of the zoom buttons. Nodes whose name contains the trimmed query (case-insensitive) in any
track get a ring (`--timeline-node-match-ring`); the others are dimmed (`--timeline-node-dimmed-opacity`) but stay in
place and clickable. A blank query clears the search. Matches survive data updates (they are recomputed) and don't
change the click selection, which keeps its own ring. Matches hidden by collisions appear when zoomed in.

### Track colour

`color` on a track paints its nodes with any CSS colour (`'#7048e8'`, `'light-dark(#0c8599, #15aabf)'`). Hover and
selected shades are derived from it. A non-string, blank colour, or one containing `;`, `{` or `}` is invalid data.

### Highlight

A dropdown between the search field and the zoom buttons switches the node colouring:

| Mode            | Colouring                                                                              |
|-----------------|----------------------------------------------------------------------------------------|
| Default         | Track `color`, or `--timeline-node-bg`                                                  |
| Time heat-map   | By duration across all tracks: shortest `--timeline-heatmap-cold` (green), through `--timeline-heatmap-mid` (orange), to longest `--timeline-heatmap-hot` (red); linear. Overrides track colours. When all durations are equal, every node is cold |

The heat of every node is rendered up front, so switching modes is CSS-only. In heat-map mode, search matches use
`--timeline-heatmap-match-ring` (blue), since the amber default ring disappears on mid-heat nodes.

### Track total

A track with a `subtitle` shows its total on the right of it: the sum of its node durations (overlaps count
separately, the same value Sort by total duration uses), formatted like the other durations (`m:ss` on
`value × timeUnit` seconds). Tracks without a subtitle have no header, so no total. A long subtitle is truncated first.

### Sort

A dropdown between the Highlight dropdown and the zoom buttons orders the tracks. It is hidden with fewer than two
tracks.

| Mode                   | Order                                                                                  |
|------------------------|----------------------------------------------------------------------------------------|
| Sort by time           | Input order of `tracks` (default)                                                       |
| Sort by total duration | Sum of the track's node durations (overlaps count separately), shortest on top, longest at the bottom. Ties keep the input order; an empty track counts as 0 |

Sorting only changes the display order. `selectedNode`, `searchMatches` and events keep referring to input positions
in `tracks`. Changing the order re-renders the bars; zoom and scroll are kept.

### Details panel

With the `details` attribute (or `timeline.details = true`), a panel sits to the right of the timeline, as tall as it.

| State           | Content                                                                         |
|-----------------|---------------------------------------------------------------------------------|
| Nothing selected | Summary of all tracks (see below), or the content of the `details-empty` slot  |
| Node selected   | Name, start – end (via `formatTime`) · duration and `metadata` (`Record<string, string>`) as key/value pairs in input order; "No metadata" when absent or empty. A × button in the top right corner unselects the node (firing `nodeselect`) |

Long keys and values wrap; many entries scroll inside the panel. A non-object `metadata` or a non-string value is invalid data.

The summary shows:

| Row        | Content                                                                                  |
|------------|------------------------------------------------------------------------------------------|
| Total time | Earliest start to latest end across all tracks                                            |
| Items      | Node count across all tracks                                                             |
| Longest    | Longest node (first on ties): duration, and its name as a button                         |
| Shortest   | Shortest node (first on ties): duration, and its name as a button                        |

Durations (here and in the node details) are formatted with the default `m:ss` formatter on `value × timeUnit` seconds, not with `formatTime`, which
may print clock times. Clicking a name selects the node (firing `nodeselect`) and scrolls it into view when it is outside the
visible area; already visible nodes don't scroll.

```html
<timeline-view details><span slot="details-empty">Pick a step</span></timeline-view>
```

### Title

Put the title in the `title` slot; it shares the header row with the zoom controls:

```html
<timeline-view><h2 slot="title">CI pipeline</h2></timeline-view>
```

Invalid `tracks` / `nodes` (end before start, non-finite values) are not thrown: the tracks are replaced with an
"Invalid data" notice, search, dropdowns and zoom are disabled, the detailed error is logged with `console.error`, and the previous state is kept. A later valid
value removes the notice. Other invalid properties (`timeUnit`, `selectedTime`, `selectedNode`, ...) throw.

## Theming

Colours use `light-dark()`; the host sets `color-scheme: light dark`, so it follows the OS. To follow a page
theme switch instead, set `timeline-view { color-scheme: inherit; }` and put `color-scheme` on the page root.

Set these CSS variables on the host:
- `--timeline-height`, `--timeline-padding`, `--timeline-gap`, `--timeline-track-gap`
- `--timeline-node-bg`, `--timeline-node-fg`, `--timeline-node-radius`, `--timeline-node-time-font`, `--timeline-node-time-fg`
- `--timeline-node-hover-bg`, `--timeline-node-selected-bg`, `--timeline-node-selected-ring`,
  `--timeline-node-selected-ring-width`
- `--timeline-track-bg`, `--timeline-track-border`
- `--timeline-ruler-height`, `--timeline-ruler-fg`, `--timeline-ruler-line`, `--timeline-font`, `--timeline-ruler-font`
- `--timeline-panel-bg`, `--timeline-panel-border`, `--timeline-panel-padding`, `--timeline-panel-radius`,
  `--timeline-title-font`, `--timeline-title-fg`, `--timeline-control-size`
- `--timeline-search-width`, `--timeline-search-bg`, `--timeline-search-fg`, `--timeline-search-border`,
  `--timeline-node-match-ring`, `--timeline-node-dimmed-opacity`, `--timeline-select-width` (Highlight dropdown, defaults to the search width)
- `--timeline-heatmap-cold`, `--timeline-heatmap-mid`, `--timeline-heatmap-hot`, `--timeline-heatmap-match-ring`
- `--timeline-details-width`, `--timeline-details-gap` (between timeline and panel), `--timeline-details-title-font`,
  `--timeline-details-font`, `--timeline-details-key-fg`, `--timeline-details-value-fg`, `--timeline-details-empty-fg`
- `--timeline-subtitle-font`, `--timeline-subtitle-fg`, `--timeline-subtitle-gap` (between subtitle and its bar)
- `--timeline-track-total-font`, `--timeline-track-total-fg` (total duration on the right of the subtitle)
- `--timeline-node-pending-opacity` (nodes after the pinned time)
- `--timeline-node-open-solid`, `--timeline-node-open-fade` (gradient of nodes without an end)
- `--timeline-cursor-width`, `--timeline-cursor-hover`, `--timeline-cursor-pinned`, `--timeline-cursor-hit-slop`
  (clickable width on each side of the pinned line)

## Files

| File            | Role                                                                  |
|-----------------|-----------------------------------------------------------------------|
| `model.ts`      | `composeTimeline`: shared origin and span, per-track items             |
| `ticks.ts`      | Ruler tick step, visible tick window                                   |
| `render.ts`     | Layout → `{ bars, ruler }` HTML strings; ticks, node details and summary → HTML |
| `collisions.ts` | Pure decisions over measured rects: hide, merge, node times fit       |
| `zoom.ts`       | Zoom limits and scroll anchoring                                      |
| `selection.ts`  | Time cursor state transitions, pointer x → time                       |
| `nodeSelection.ts` | Node selection toggle and validation                               |
| `summary.ts`    | Totals, longest/shortest node, scroll that reveals a node             |
| `search.ts`     | Query normalization, node name matching                               |
| `heatmap.ts`    | Highlight modes, duration range and per-node heat                     |
| `sort.ts`       | Sort modes, track total duration and display order                    |
| `format.ts`     | Default time formatter                                                |
| `element.ts`    | Custom element: shell, state, measuring, scroll sync, wheel           |
| `style.css`     | All styling; geometry from CSS variables                              |
