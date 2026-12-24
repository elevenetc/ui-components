# AGENTS.md

A repo of reusable, framework-free UI components: custom elements with shadow DOM, written in TypeScript and built
with Vite. Local use only; publishing is out of scope.

**Read `docs/component-guidelines.md` before building or changing a component.** It defines the architecture.

## Layout

```
src/
  components/<name>/   one folder per component: model, render, element, style.css, tests, README.md, index.ts
  shared/              code used by 2+ components (ui.css: shared palette and controls, shadow root setup, scroll sync, wheel, pinch zoom, time-axis zoom and ruler ticks, measuring, html escape, search query, colour check, highlight and heat, invalid data notice)
  index.ts             re-exports every component
demo/
  main.ts              tab shell; ?tab=<id> selects the page
  tabs.ts              tab registry
  <name>/page.ts       exports mount(container); <name>/cases.ts holds the demo cases
  shared/delivery.ts   food-delivery example shared by the demo tabs (graph spec, event sources, order generator)
docs/                  guidelines
```

## Commands

| Command          | Purpose                              |
|------------------|--------------------------------------|
| `pnpm dev`       | Demo at http://localhost:5173        |
| `pnpm test`      | Unit tests (Vitest, Node)            |
| `pnpm typecheck` | TypeScript, strict                   |
| `pnpm build`     | Library build, one entry per component |

## Adding a component

1. Create `src/components/<name>/` with this split: pure `model.ts` and `render.ts`, a thin
   `element.ts`, `style.css`, colocated tests, `README.md` (API + theming) and `index.ts`.
2. Reuse `src/shared/`. Move code there only once a second component needs it.
3. Export from `src/index.ts`, add an entry to `package.json` `exports` and to `vite.config.ts` `build.lib.entry`.
4. Add a demo tab: `demo/<name>/page.ts` + `cases.ts`, registered in `demo/tabs.ts`. Cover every edge case the
   component handles.
5. Verify: `pnpm typecheck && pnpm test`, then check the demo with headless `playwright-cli` (measure with `eval`,
   look at screenshots).

## Code style

- Functional style. Pure functions for every decision. Classes only for custom elements. No stateless
  single-method classes.
- Comment the non-obvious *why* (browser quirks, edge cases). Don't comment self-explanatory code.
- Strict TypeScript, `noUncheckedIndexedAccess`. Relative imports include the `.ts` extension.
- The CSS of each component lives in its own `style.css`, imported with `?inline`.
