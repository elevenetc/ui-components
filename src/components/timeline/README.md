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

Invalid input (end before start, non-finite values) throws, and the previous state is kept.

## Theming

Set these CSS variables on the host:
- `--timeline-height`, `--timeline-padding`, `--timeline-gap`, `--timeline-track-gap`
- `--timeline-node-bg`, `--timeline-node-fg`, `--timeline-node-radius`
- `--timeline-track-bg`, `--timeline-track-border`
- `--timeline-ruler-height`, `--timeline-ruler-fg`, `--timeline-ruler-line`, `--timeline-font`, `--timeline-ruler-font`

## Files

| File            | Role                                                                  |
|-----------------|-----------------------------------------------------------------------|
| `model.ts`      | `composeTimeline`: shared origin and span, per-track items, ruler ticks |
| `render.ts`     | Layout → `{ bars, ruler }` HTML strings                               |
| `collisions.ts` | Pure decisions over measured rects: hide, merge, tick label overlap    |
| `zoom.ts`       | Zoom limits and scroll anchoring                                      |
| `format.ts`     | Default tick formatter                                                |
| `element.ts`    | Custom element: shell, state, measuring, scroll sync, wheel           |
| `style.css`     | All styling; geometry from CSS variables                              |
