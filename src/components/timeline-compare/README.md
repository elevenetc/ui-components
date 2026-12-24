# timeline-compare

`<timeline-compare>` compares the event timelines of many runs (for example food delivery orders) on one elapsed-time axis
measured from each run's anchor (for example the order time). Like `<timeline-view>` tracks, events are grouped by
source into lanes: a collapsed lane shows all of a source's events on one line, labelled with their names; an open lane
has a header with the source totals and one row per event with its statistics. It has three modes:

| Mode | Question | Selection | Bars | Columns |
|---|---|---|---|---|
| Individual vs group | What was unusual about this run? | One run and group A (at least 1 other run) | Two bars, as in Group vs group but without A/B tags: A's P50 interval above (muted), the run's actual span below (solid), each labelled with its duration | Actual · P50 (of A) · vs P50 (`same` within ±5%, otherwise %; extra and skipped steps as time) |
| Group vs group | Which steps changed between the groups? | Groups A and B (at least 1 run each) | A P50 interval above, B below, on the same scale. A in the source colour, B in the same colour with the hue turned by `--compare-group-hue-shift` (40°), also on the row's A/B tags; the source's open/close triangle is split half A, half B | A P50 · B P50 · Change B − A |
| Aggregate (default) | When do events happen, and how much do they vary? | Group A (at least 2 runs) | P50 interval; a line through its middle, behind it, runs from the P5 start to the P95 end, with a dot at each end | Duration Min · P5 · P50 · P95 · Max · Mean |

```ts
import { defineTimelineCompareElement } from 'graph-timeline/timeline-compare';

defineTimelineCompareElement();
const compare = document.createElement('timeline-compare');
compare.noun = 'order';
compare.sources = [{ id: 'kitchen', label: 'Restaurant: kitchen', color: '#e8890c' }];
compare.groups = [{ id: 'before', label: 'Before', runIds: ['o1', 'o2'] }];
compare.runs = [
  { runId: 'o1', anchor: 0, events: [{ spanId: 'c', sourceId: 'kitchen', eventKey: 'cooking', label: 'Cooking', start: 360_000, end: 1_260_000 }] },
  { runId: 'o2', anchor: 0, events: [{ spanId: 'c', sourceId: 'kitchen', eventKey: 'cooking', label: 'Cooking', start: 300_000, end: 1_020_000 }] },
];
compare.groupA = ['o1', 'o2'];
document.body.append(compare);
```

## API

| Member | Description |
|---|---|
| `runs` | `{ runId, label?, workflowId?, anchor: number \| null, events: Span[] }[]`. `Span` is `{ spanId, sourceId, eventKey, label, occurrenceKey?, start, end? }`. Times are absolute, in the same units as `anchor` (milliseconds by default) |
| `sources` | `{ id, label?, color? }[]`. Bar colour and label for each `sourceId` |
| `groups` | `{ id, label, runIds }[]`. Presets shown in the group pickers. A group whose runs match a preset is shown with the preset's label |
| `mode` | `'individual' \| 'groups' \| 'aggregate'`. Switching to `'groups'` while B is empty copies A into B |
| `groupA`, `groupB` | Run IDs. Duplicates and unknown IDs are ignored (unknown IDs produce a warning) |
| `selectedRun` | Run ID for Individual mode, or `null`. If it is also in A, it is left out of A's statistics |
| `order` | `'start'` (default: ascending A P50 start) `\| 'duration'` (longest A P50 duration first). Rows that are missing from A go last |
| `timeUnit` | Seconds per value unit: `0.001` (default) for milliseconds, `1` for seconds |
| `noun` (attribute) | Singular word for a run, used in labels and prompts (default `run`) |
| `zoom`, `zoomIn()`, `zoomOut()`, `fit()` | Plot width multiplier: buttons in ×2 steps, Ctrl/⌘ + wheel and trackpad pinch continuously at the pointer. Fit sets zoom to 1 |
| `openLanes` | Source IDs of the lanes shown one row per event (default none: every source is one line). A source with a single event is always just that event's row |
| `swap()` | Exchanges A and B |
| `comparechange` event | `detail: { mode, groupA, groupB, run, order }`. Fired on user changes |
| `selectedRow` | Key of the highlighted row: an event row (`rowKey(…)`) or a lane (`laneKey(sourceId)`), or `null` |
| `rowselect` event | `detail: { row }`. Fired when the user selects a row or clears the selection |
| `lanetoggle` event | `detail: { source, open }`. Fired when the user opens or closes a lane |

`runs`, `sources` and `groups` are data setters. Invalid data does not throw: it logs the error, shows an
"Invalid data" notice and makes the toolbar inert. The other setters throw on invalid values.

## Data rules

| Rule | Behaviour |
|---|---|
| Workflow | All runs with a `workflowId` must share it, otherwise the data is invalid |
| Duplicates | Identical runs with the same ID, and identical spans with the same ID, are merged. Conflicting duplicates produce a warning: for a run the first record is kept; for a span all copies are left out |
| Missing anchor | The run is excluded from every group and counted in a warning. If the selected run has no anchor, it can't be plotted |
| Matching | A row is identified by source + event key + occurrence. `occurrenceKey` is used when present. Otherwise repeats are numbered `#1`, `#2`… by start time, then span ID, before incomplete spans are excluded, and a warning explains that a skipped attempt can shift this matching. Retries are never merged into one span |
| Offsets | `start − anchor`, `end − anchor`, `end − start`. Negative offsets and zero durations are kept |
| Lane total | Per run: first start to last end of the source's complete events, and the sum of their durations (as the timeline's track total). With an event without an end the total has no end either and is left out of the comparison (a sum of only the complete events would look faster); invalid when no event is complete. The lane's columns, order and alert use this total |
| Span without an end (`end` missing or null) | Drawn as in the timeline: a bar fading out from its start to the run's next event of the same source, or to the plot end (the axis then gets 10% more room). Actual says "No end", vs P50 `—`. Never a sample; its lane total has no end and is not compared either: no end doesn't mean still running |
| Invalid span (non-finite times, end before start) | Counted as invalid. Never used as a sample |
| Statistics | Fixed, no options, in P notation: **P50** (half of the runs take less, half more) everywhere; the spread is **P5–P95**. Aggregate also lists Min, Max and Mean; the mean is not used elsewhere, since one slow outlier would shift it. Each row and group is computed separately. Quantiles use Type 7 (linear at `h = (n − 1) q`). An empty series has no value and is shown as `—`, never as zero |
| Longer, shorter, same | Individual mode: against the A P50. Within ±5% of it is "about as long as usual" |
| Extra and skipped steps | Individual mode: an event fewer than half of A has has a P50 of zero. Such an event is an **extra step**: P50 `none`, no A bar, vs P50 `+duration`. A usual event this run lacks is a **skipped step**: vs P50 `−P50`. So the event differences add up to the lane's (the lane total sums the events of each run) |
| Longer or shorter | Individual mode: Actual and vs P50 turn red when the run took longer than the A P50, green when shorter; within ±5% they stay uncoloured. An extra step counts as longer, a skipped one as shorter. Any sample size. No icon on the plot |
| Percentages | `100 × Δ / base`, rounded. A zero base shows `—`, and the delta in the cell's title |

## Interaction

- Toolbar: mode switch, run picker, A and B group pickers (presets, filter, All/None for the filtered runs,
  checkboxes, a marker for runs in both groups), Swap, row order, zoom and Fit. While something is wrong (overlapping
  groups, runs without an anchor, unknown IDs, duplicates, repeat matching), a ⚠ button after the pickers opens the
  list of issues; otherwise it is hidden.
  Controls that don't apply to the current mode are hidden.
- Lanes: a click on the source name, Enter or → opens a lane, ← closes it (← on an event row moves to its lane). The
  triangle shows the source colour; a source with a single event has no triangle and shows a dot instead.
- Selection: a click on a row's plot or values (or on an event's name), or Space, highlights the whole line; again, or
  Escape, clears it. One row at a time. No popup: everything is in the row. ↑ and ↓ move between rows.
- The axis fits zero, negative offsets and every visible mark. In Aggregate it covers the spread lines (P5 start to P95 end), not
  outliers.
- Scrolling: one scroller for the whole chart. Horizontal gestures scroll it from anywhere in the component; it
  scrolls vertically once taller than `--compare-max-height` (70vh). The ruler and column headers stay pinned at the
  top, the event names on the left and the values on the right.
- Durations are written inside the bars of event rows. Bars of collapsed lanes have no labels and no spread line;
  open the lane for the events. While a bar is partly scrolled out, its label sticks to the plot's left edge,
  like timeline node names. A bar narrower than its label shows none.
- Narrow (container under 700 px): a narrower label column; the value columns stay, and the plot scrolls horizontally.
- A visually hidden table repeats the chart for screen readers.

## Theming

The palette and header controls come from `src/shared/ui.css`, shared with `<timeline-view>` and `<graph-view>`:
setting a `--ui-*` variable on the host restyles all of them. Set these on the host to override this component only: `--compare-font`, `--compare-small-font`, `--compare-title-font`, `--compare-fg`,
`--compare-muted-fg`, `--compare-panel-bg`, `--compare-panel-border`, `--compare-plot-bg`, `--compare-line`,
`--compare-grid-line`, `--compare-control-bg`, `--compare-control-border`, `--compare-control-size`,
`--compare-accent`, `--compare-bar-color` (sources without a colour), `--compare-group-hue-shift`, `--compare-alert`,
`--compare-up`, `--compare-down`, `--compare-warning-fg`, `--compare-muted-mix` (how much colour group A and the
baseline keep), `--compare-radius`, `--compare-bar-radius`, `--compare-bar-height` (40px, as the timeline), `--compare-padding` and `--compare-gap` (3px), `--compare-row-height` (bar height plus padding), `--compare-label-width`,
`--compare-cell-width`, `--compare-plot-inset`, `--compare-max-height`, `--compare-bar-label-font`, `--compare-bar-fg`,
`--compare-panel-padding`, `--compare-plot-radius`, `--compare-field-bg`.

## Files

| File | Role |
|---|---|
| `model.ts` | Input types, validation, deduplication |
| `matching.ts` | Rows (source, event, occurrence), lanes (source) and observations per run |
| `stats.ts` | Type 7 quantiles, `Stats` |
| `summary.ts` | Row summary for a group |
| `compare.ts` | `composeCompare`: lanes with their totals and rows, columns, alerts, statuses, domain and warnings for a mode |
| `order.ts` | Order of lanes and of the rows inside each lane |
| `selection.ts` | Modes, swap, group toggling |
| `scale.ts` | Fitted domain, ticks, duration domain |
| `format.ts` | Value, signed, percent and axis formats |
| `render.ts` | HTML strings for rows, marks, pickers and the screen-reader table |
| `element.ts` | Custom element: shell, state, events, zoom, ticks |
| `style.css` | Styling. Geometry comes from CSS variables |
