# UI components

Reusable, framework-free UI components: custom elements with shadow DOM, themeable with CSS variables, written in
TypeScript.

| Component                                                     | Element              | Description                                                         |
|---------------------------------------------------------------|----------------------|---------------------------------------------------------------------|
| [timeline](src/components/timeline/README.md)                 | `<timeline-view>`    | Stacked time-range bars with a shared ruler, zoom and synced scroll |
| [graph](src/components/graph/README.md)                       | `<graph-view>`       | Grid-laid-out graph diagram with groups, run overlay, zoom and pan  |
| [timeline-compare](src/components/timeline-compare/README.md) | `<timeline-compare>` | Event timelines of many runs compared on one elapsed-time axis      |

## Usage

```bash
pnpm install
pnpm dev        # demo: http://localhost:5173/?tab=timeline
pnpm test
pnpm build
```

The package is not published to npm.

```ts
import { defineTimelineElement } from 'graph-timeline/timeline';
import { defineGraphElement } from 'graph-timeline/graph';
import { defineTimelineCompareElement } from 'graph-timeline/timeline-compare';
```

## Docs

- [Component guidelines](docs/component-guidelines.md): how components are built here.
- [AGENTS.md](AGENTS.md): repo layout and the checklist for adding a component.

## License

[MIT](LICENSE)
