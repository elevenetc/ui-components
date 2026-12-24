# Component guidelines

Rules for building components in this repo, based on [Pierre](https://github.com/pierrecomputer/pierre)
(`diffs`, `trees`).

## Layers

```mermaid
flowchart LR
    M["Model<br/>(pure functions)"] --> R["Render<br/>(pure: layout → HTML strings)"]
    R --> E["Custom element<br/>(shadow DOM, state, events)"]
    E -. "measure after layout" .-> C["Layout-dependent passes<br/>(pure decision functions)"]
    C -. "data-* / CSS vars" .-> E
```

| Layer   | Rules                                                                                              |
|---------|----------------------------------------------------------------------------------------------------|
| Model   | Pure, framework-free, no DOM. Validates input and throws with a message that names the bad item and field. |
| Render  | Pure `layout → string`. Escape all user text (`shared/html.ts`). Usable for SSR later.             |
| Element | Thin: owns state, the static shell, events and DOM writes. Delegates every decision to pure functions. |
| Shared  | Code needed by 2+ components goes to `src/shared/`. Rendering and virtualization stay per component. |

Framework wrappers (React etc.) stay thin. They create the element and pass properties; framework content goes into
light-DOM `slot` children, never portals.

## Element API

- Data goes in through **properties**, not attributes. Attributes are only for simple configuration.
- Validate before committing state: render first, assign after. Invalid input leaves the previous state intact.
- Data setters (`createApplyData` in `shared/invalidData.ts`) don't throw at the caller: they log the detailed error with
  `console.error` and show a neutral "Invalid data" notice in place of the content; the header controls become inert.
  Other setters (selection, search, modes) still throw.
- Call `upgradeProperties` in `connectedCallback`, so values set before the element was defined are not lost.
- Export a `TAG_NAME` const, `defineXxxElement(tagName?)` (idempotent via `defineElement`), and an
  `HTMLElementTagNameMap` entry.
- Keep public methods few and explicit. Everything else is private (`#field`).

## Rendering

- Shadow DOM with one adopted stylesheet shared by all instances (`createShadowRoot`). An inline `<style>` is the fallback.
- **Static shell, dynamic content.** Build controls and scrollers once. Data updates replace only the content
  containers, so focus, scroll position and zoom survive.
- Bulk DOM goes in through `innerHTML` of a pre-built string. There is no virtual DOM.
- Style hooks are `data-*` attributes, not classes.
- Rendering is DOM + CSS only: no canvas or WebGL. A hidden canvas is acceptable only for text measurement.

## Styling

- Layers: `@layer base, theme, unsafe;`. Everything themeable is a `--<component>-*` CSS variable on `:host`.
- One look for all components: `shared/ui.css` holds the palette (`--ui-*`) and the header controls
  (`data-ui-button`, `data-ui-field`, `data-ui-select`, `data-ui-group`). Each element prepends it to its own stylesheet
  (`uiCss + css`), defaults its `--<component>-*` variables to `--ui-*`, and points the `--control-*` hooks at its own
  variables. New components reuse these hooks instead of styling their own buttons and fields.
- Use `light-dark()` for colours and `color-mix()` for derived shades.
- Keep geometry in CSS: positions are percentages computed from CSS variables (`var(--offset) / var(--total) * 100%`), so zoom
  and resize need no re-render.
- Use **geometry, not borders** for sub-pixel spacing. Browsers snap border widths to device pixels (1.5px → 1px).
- Radii are concentric: outer radius = inner radius + padding + border.
- Use `overflow: clip` instead of `hidden` when a descendant is `position: sticky`; `hidden` creates a scroll container.

## Layout-dependent decisions

Some decisions need rendered pixels: collisions, label overlap, whether something fits.

1. Make the decision a **pure function** over measured rects (`(rects, options) → flags`). Unit-test it.
2. Measure in **one batch** per frame (`requestAnimationFrame`), plus a `ResizeObserver` for size changes.
3. Before measuring, **clear the styles the previous pass derived**, or you measure your own output.
4. Measure in CSS px: divide by the container scale (`measureWithin`), because ancestor `zoom` or `transform` changes
   `getBoundingClientRect`.
5. Hide with `visibility: hidden`, not `display: none`, so the hidden element keeps its geometry for the next pass.
6. Apply results as `data-*` attributes and CSS variables only. No re-render.

## Scrolling and zoom

- Zoom is a CSS variable that multiplies the content width. Anchor the viewport centre when it changes, or the pointer
  for Ctrl/⌘ + wheel and trackpad pinch (`listenPinchZoom` folds them into one update per frame).
- Cap content at **8,000,000 px**. Larger elements are unreliable in browsers.
- Keep fixed chrome (frames, rounded corners) outside the scrollers. Clip scrolling content with a rounded, inset
  scroller.
- Use `createScrollSync` for several scrollers that share a position. It ignores the async scroll events caused by its
  own writes; otherwise a stale queued event overrides a newer scroll.
- Handle horizontal wheel gestures on the whole component (`horizontalWheelDelta`), so gaps and padding scroll too.
  Leave vertical gestures to the page.

## Performance edge cases

| Problem                            | Simple solution and why it fails             | Approach                                                                 |
|------------------------------------|----------------------------------------------|--------------------------------------------------------------------------|
| Many items (10k+)                  | Render all: DOM too big                      | Virtualize visible rows/ranges with overscan; keep reused rows in place   |
| Random access into nested data     | Flatten on every change: O(n)                | Store aggregates (counts) in the model; read windows without flattening   |
| Large absolute values (epoch ms)   | Pass to CSS as-is: float precision lost      | Normalize to offsets from an origin before CSS                            |
| Division by zero in CSS (`total 0`)| Trust input                                  | Fall back to a safe value in the model (`total \|\| 1`)                 |
| Items too small for the space      | Let them overlap                             | After layout: hide the narrower one, merge neighbours flush              |
| Expensive updates                  | Re-render everything                         | Static shell + content replace; CSS-only state changes where possible     |
| Many renders per frame             | Render per update                            | Batch into one `requestAnimationFrame`                                    |
| Slow enrichment (e.g. highlighting)| Block until ready                            | Render the cheap version first, upgrade later (worker if heavy)           |
| Worker transfer cost               | `postMessage` object trees                   | Compact typed-array formats + string table                                |
| Hot loops dominated by allocation  | Rewrite everything in Wasm                   | Wasm only where profiling proves it, always with a JS fallback            |

## Motion and accessibility

- Don't animate layout (height, position, width). Opacity and colour transitions only, behind `prefers-reduced-motion`.
- Use semantic structure (`ol`/`li`, `button`) plus `aria-label` for icon buttons and unlabeled groups.
- Hidden or merged items must still be reachable some other way (tooltip, zoom).

## Testing and verification

- Every pure function (model, render, decisions, maths) has a colocated `*.test.ts` in the Node environment.
- DOM behaviour is checked in the demo with headless `playwright-cli`: measure positions with `eval`, and check
  screenshots for every edge case.
- Every edge case the component handles gets a demo case. That is both documentation and a manual regression check.
