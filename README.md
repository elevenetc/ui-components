# UI components

Reusable, framework-free UI components: custom elements with shadow DOM, themeable with CSS variables, written in
TypeScript.

| Component                                    | Element           | Description                                                          |
|----------------------------------------------|-------------------|----------------------------------------------------------------------|
| [timeline](src/components/timeline/README.md) | `<timeline-view>` | Stacked time-range bars with a shared ruler, zoom and synced scroll  |
| [graph](src/components/graph/README.md)       | `<graph-view>`    | Grid-laid-out graph diagram with groups, run overlay, zoom and pan   |

## Usage

```bash
pnpm install
pnpm dev        # demo: http://localhost:5173/?tab=timeline
pnpm test
pnpm build
```

```ts
import { defineTimelineElement } from 'graph-timeline/timeline';
import { defineGraphElement } from 'graph-timeline/graph';
```

## Docs

- [Component guidelines](docs/component-guidelines.md): how components are built here.
- [AGENTS.md](AGENTS.md): repo layout and the checklist for adding a component.

## License

[MIT](LICENSE)
