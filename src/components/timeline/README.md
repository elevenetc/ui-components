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
| `tracks`                     | `{ label?, nodes: { name, start, end }[] }[]`. Stacked bars sharing time, ruler, zoom and scroll |
| `nodes`                      | Shorthand for a single track                                                             |
| `formatTick(offset, value)`  | Ruler label. The default treats values as seconds (`m:ss`)                               |
| `zoom`, `zoomIn()`, `zoomOut()` | Content width multiplier (×2 steps, capped at 8M px content)                          |
| `selectedTime`               | Absolute pinned time or `null`. Setting a number pins the time cursor there             |
| `timeselect` event           | `detail: { time: number \| null }`. Fired when a click pins, moves or releases the cursor |

### Time cursor

A vertical line across all bars and the ruler. Only the ruler reacts to the pointer; the bars don't.

| State  | Behaviour                                                                 |
|--------|---------------------------------------------------------------------------|
| Free   | Follows the pointer over the ruler, hidden when the pointer leaves it     |
| Pinned | A click on the ruler pins it. It stays put on hover, scroll and zoom       |
| Move   | A click on another time on the ruler moves the pin there                    |
| Release | A click on the pinned line itself (anywhere along it) releases it: it follows the pointer again |

### Title

Put the title in the `title` slot; it shares the header row with the zoom controls:

```html
<timeline-view><h2 slot="title">CI pipeline</h2></timeline-view>
```

Invalid input (end before start, non-finite values) throws, and the previous state is kept.

## Theming

Set these CSS variables on the host:
- `--timeline-height`, `--timeline-padding`, `--timeline-gap`, `--timeline-track-gap`
- `--timeline-node-bg`, `--timeline-node-fg`, `--timeline-node-radius`
- `--timeline-track-bg`, `--timeline-track-border`
- `--timeline-ruler-height`, `--timeline-ruler-fg`, `--timeline-ruler-line`, `--timeline-font`, `--timeline-ruler-font`
- `--timeline-panel-bg`, `--timeline-panel-border`, `--timeline-panel-padding`, `--timeline-panel-radius`,
  `--timeline-title-font`, `--timeline-title-fg`, `--timeline-control-size`
- `--timeline-cursor-width`, `--timeline-cursor-hover`, `--timeline-cursor-pinned`, `--timeline-cursor-hit-slop`
  (clickable width on each side of the pinned line)

## Files

| File            | Role                                                                  |
|-----------------|-----------------------------------------------------------------------|
| `model.ts`      | `composeTimeline`: shared origin and span, per-track items, ruler ticks |
| `render.ts`     | Layout → `{ bars, ruler }` HTML strings                               |
| `collisions.ts` | Pure decisions over measured rects: hide, merge, tick label overlap    |
| `zoom.ts`       | Zoom limits and scroll anchoring                                      |
| `selection.ts`  | Time cursor state transitions, pointer x → time                       |
| `format.ts`     | Default tick formatter                                                |
| `element.ts`    | Custom element: shell, state, measuring, scroll sync, wheel           |
| `style.css`     | All styling; geometry from CSS variables                              |
