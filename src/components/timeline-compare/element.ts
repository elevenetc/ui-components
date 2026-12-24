import uiCss from '../../shared/ui.css?inline';
import css from './style.css?inline';
import { escapeHtml } from '../../shared/html.ts';
import { createShadowRoot, defineElement, upgradeProperties } from '../../shared/element.ts';
import { createApplyData, INVALID_DATA_HTML, type ApplyData } from '../../shared/invalidData.ts';
import { horizontalWheelDelta } from '../../shared/wheel.ts';
import { listenPinchZoom } from '../../shared/pinchZoom.ts';
import { anchoredScroll, clampZoom } from '../../shared/zoom.ts';
import { coversVisible, tickStep, type TickWindow } from '../../shared/ticks.ts';
import { maxZoomFor, ZOOM_STEP } from '../../shared/axisZoom.ts';
import { composeCompare, type CompareLayout } from './compare.ts';
import { matchRuns, type MatchedRuns } from './matching.ts';
import {
  assertValidGroups,
  assertValidSources,
  normalizeRuns,
  type CompareGroup,
  type CompareRun,
  type CompareSource,
} from './model.ts';
import { isOrder, ORDER_LABELS, ORDERS, type CompareOrder } from './order.ts';
import {
  renderColumnsHtml,
  renderPickerListHtml,
  renderPresetsHtml,
  renderRowsHtml,
  renderRunOptionsHtml,
  renderTableHtml,
  renderTicksHtml,
  renderWarningsHtml,
} from './render.ts';
import { ticksBetween } from './scale.ts';
import {
  DEFAULT_SELECTION,
  isMode,
  MODE_LABELS,
  MODES,
  setMode,
  swapGroups,
  toggleRuns,
  type CompareMode,
  type CompareSelection,
} from './selection.ts';

export const TIMELINE_COMPARE_TAG_NAME = 'timeline-compare';

export interface CompareChangeEventDetail {
  mode: CompareMode;
  groupA: readonly string[];
  groupB: readonly string[];
  run: string | null;
  order: CompareOrder;
}

export interface RowSelectEventDetail {
  /** Key of the selected row (an event row or a lane), or `null` when the selection was cleared. */
  row: string | null;
}

export interface LaneToggleEventDetail {
  /** Source ID of the lane. */
  source: string;
  open: boolean;
}

type GroupName = 'a' | 'b';

const MIN_TICK_SPACING_PX = 80;
/** Room a ruler label needs right of its tick. */
const TICK_LABEL_PX = 48;

const options = (values: readonly string[], labels: Readonly<Record<string, string>>): string =>
  values.map((value) => `<option value="${value}">${labels[value]}</option>`).join('');

const selectField = (name: string, label: string, content: string): string =>
  `<span data-${name}-field data-ui-select><select data-${name} data-ui-field aria-label="${label}" title="${label}">${content}</select></span>`;

const pickerHtml = (group: GroupName): string =>
  `<div data-picker popover id="picker-${group}" data-group="${group}" role="dialog">` +
  `<div data-picker-head><strong data-picker-title></strong><span data-picker-count></span></div>` +
  `<div data-presets></div>` +
  `<div data-picker-tools>` +
  `<input type="search" data-picker-filter data-ui-field placeholder="Filter" aria-label="Filter" autocomplete="off" spellcheck="false">` +
  `<button type="button" data-picker-all data-ui-field>All</button><button type="button" data-picker-none data-ui-field>None</button>` +
  `</div>` +
  `<ul data-picker-list></ul>` +
  `</div>`;

// Static shell: controls keep focus and the chart keeps its scroll position across updates.
// Header like the other components (title, dropdowns, zoom); the comparison controls get their own row below.
const SHELL_HTML =
  `<div data-root>` +
  `<div data-header>` +
  `<div data-title><slot name="title"></slot></div>` +
  selectField('order', 'Row order', options(ORDERS, ORDER_LABELS)) +
  `<div data-ui-group role="group" aria-label="Zoom">` +
  `<button type="button" data-zoom="out" data-ui-button aria-label="Zoom out">\u2212</button>` +
  `<button type="button" data-zoom="in" data-ui-button aria-label="Zoom in">+</button>` +
  `<button type="button" data-zoom="fit" data-ui-button="text" aria-label="Fit to view">Fit</button>` +
  `</div>` +
  `</div>` +
  `<div data-toolbar>` +
  `<div data-modes role="radiogroup" aria-label="Comparison mode">` +
  MODES.map((mode) => `<label><input type="radio" name="mode" value="${mode}"><span>${MODE_LABELS[mode]}</span></label>`).join('') +
  `</div>` +
  selectField('run', 'Selected run', '') +
  `<button type="button" data-cohort="a" data-ui-field popovertarget="picker-a" aria-haspopup="dialog"></button>` +
  `<button type="button" data-swap data-ui-button aria-label="Swap A and B" title="Swap A and B">\u21c4</button>` +
  `<button type="button" data-cohort="b" data-ui-field popovertarget="picker-b" aria-haspopup="dialog"></button>` +
  `<button type="button" data-issues-button data-ui-button popovertarget="issues" aria-haspopup="dialog" hidden>\u26a0\ufe0e</button>` +
  `</div>` +
  pickerHtml('a') +
  pickerHtml('b') +
  `<div data-issues popover id="issues" role="dialog" aria-label="Issues"><strong>Issues</strong><ul data-issues-list></ul></div>` +
  `<div data-content>` +
  `<p data-prompt role="status"></p>` +
  `<div data-chart>` +
  `<div data-grid>` +
  `<div data-head-label></div>` +
  `<div data-ruler aria-hidden="true"></div>` +
  `<div data-head-cells><span data-columns></span></div>` +
  `<div data-pin="left" aria-hidden="true"></div><div data-pin="right" aria-hidden="true"></div>` +
  `<div data-rows></div>` +
  `</div>` +
  `</div>` +
  INVALID_DATA_HTML +
  `</div>` +
  `<div data-sr-table></div>` +
  `</div>`;

export class TimelineCompareElement extends HTMLElement {
  #runs: readonly CompareRun[] = [];
  #matched: MatchedRuns = matchRuns([]);
  #conflicts: readonly string[] = [];
  #sources: readonly CompareSource[] = [];
  #groups: readonly CompareGroup[] = [];
  #selection: CompareSelection = DEFAULT_SELECTION;
  #order: CompareOrder = 'start';
  #unitSeconds = 0.001;
  #zoom = 1;
  #openLanes: ReadonlySet<string> = new Set();
  #selectedRow: string | null = null;
  #layout: CompareLayout;
  #tickWindow: TickWindow | null = null;
  readonly #filters: Record<GroupName, string> = { a: '', b: '' };
  readonly #root: ShadowRoot;
  readonly #rootElement: HTMLElement;
  readonly #chart: HTMLElement;
  readonly #grid: HTMLElement;
  readonly #ruler: HTMLElement;
  readonly #rows: HTMLElement;
  readonly #runSelect: HTMLSelectElement;
  readonly #orderSelect: HTMLSelectElement;
  readonly #zoomIn: HTMLButtonElement;
  readonly #zoomOut: HTMLButtonElement;
  readonly #fit: HTMLButtonElement;
  readonly #applyData: ApplyData;
  readonly #resizeObserver = new ResizeObserver(() => this.#applyZoom(this.#zoom));

  constructor() {
    super();
    this.#root = createShadowRoot(this, uiCss + css, SHELL_HTML);
    const $ = <T extends HTMLElement>(selector: string): T => this.#root.querySelector<T>(selector)!;
    this.#rootElement = $('[data-root]');
    this.#chart = $('[data-chart]');
    this.#grid = $('[data-grid]');
    this.#ruler = $('[data-ruler]');
    this.#rows = $('[data-rows]');
    this.#runSelect = $('[data-run]');
    this.#orderSelect = $('[data-order]');
    this.#zoomIn = $('[data-zoom="in"]');
    this.#zoomOut = $('[data-zoom="out"]');
    this.#fit = $('[data-zoom="fit"]');
    this.#applyData = createApplyData(this, $('[data-content]'), [
      $('[data-toolbar]'),
      ...this.#root.querySelectorAll<HTMLElement>('[data-header] > :not([data-title])'),
    ]);

    $('[data-modes]').addEventListener('change', (event) => {
      const value = (event.target as HTMLInputElement).value;
      if (isMode(value)) this.#userSelect(setMode(this.#selection, value));
    });
    this.#runSelect.addEventListener('change', () => this.#userSelect({ ...this.#selection, run: this.#runSelect.value || null }));
    $('[data-swap]').addEventListener('click', () => this.#userSelect(swapGroups(this.#selection)));
    this.#orderSelect.addEventListener('change', () => {
      this.order = this.#orderSelect.value as CompareOrder;
      this.#dispatchChange();
    });
    this.#zoomIn.addEventListener('click', () => this.zoomIn());
    this.#zoomOut.addEventListener('click', () => this.zoomOut());
    this.#fit.addEventListener('click', () => this.fit());
    this.#root.querySelectorAll<HTMLElement>('[data-picker]').forEach((picker) => this.#wirePicker(picker));
    placeUnder($('[data-issues]'), $('[data-issues-button]'));

    this.#chart.addEventListener('scroll', () => this.#onScroll(), { passive: true });
    // Not passive: horizontal gestures anywhere in the component scroll the chart (see horizontalWheelDelta)
    this.#rootElement.addEventListener('wheel', (event) => this.#onWheel(event), { passive: false });
    // Ctrl/cmd + wheel and trackpad pinch zoom continuously, keeping the time under the pointer in place
    listenPinchZoom(this.#chart, (factor, clientX) => {
      const head = this.#root.querySelector<HTMLElement>('[data-head-label]')!;
      this.#applyZoom(this.#zoom * factor, clientX - this.#chart.getBoundingClientRect().left - head.offsetWidth);
    });
    // A lane's title opens and closes it; anywhere else a click selects the row (again: clears it)
    this.#rows.addEventListener('click', (event) => {
      const target = event.target instanceof Element ? event.target : null;
      const row = target?.closest<HTMLElement>('[data-row]');
      if (!row) return;
      if (row.dataset.lane !== undefined && target!.closest('[data-row-label]')) this.#toggleLane(row.dataset.lane);
      else this.#selectRow(row.dataset.key === this.#selectedRow ? null : row.dataset.key!);
    });
    this.#rows.addEventListener('keydown', (event) => this.#onRowsKeydown(event));

    this.#layout = this.#compose();
    this.#update();
  }

  connectedCallback(): void {
    upgradeProperties<TimelineCompareElement>(this, [
      'runs', 'sources', 'groups', 'mode', 'groupA', 'groupB', 'selectedRun', 'order', 'timeUnit', 'noun', 'zoom', 'openLanes', 'selectedRow',
    ]);
    this.#resizeObserver.observe(this.#chart);
  }

  disconnectedCallback(): void {
    this.#resizeObserver.disconnect();
  }

  /** Runs to compare (e.g. orders), each with its events relative to an anchor. */
  get runs(): readonly CompareRun[] {
    return this.#runs;
  }

  set runs(runs: readonly CompareRun[]) {
    this.#applyData('runs', () => {
      const { runs: normalized, conflicts } = normalizeRuns(runs);
      const matched = matchRuns(normalized);
      this.#runs = runs;
      this.#matched = matched;
      this.#conflicts = conflicts;
      this.#runSelect.innerHTML = renderRunOptionsHtml(normalized, this.noun);
      this.#update();
    });
  }

  /** Event sources (e.g. restaurant, courier): labels and bar colours. */
  get sources(): readonly CompareSource[] {
    return this.#sources;
  }

  set sources(sources: readonly CompareSource[]) {
    this.#applyData('sources', () => {
      assertValidSources(sources);
      this.#sources = sources;
      this.#update();
    });
  }

  /** Named selections offered in the group pickers. */
  get groups(): readonly CompareGroup[] {
    return this.#groups;
  }

  set groups(groups: readonly CompareGroup[]) {
    this.#applyData('groups', () => {
      assertValidGroups(groups);
      this.#groups = groups;
      this.#update();
    });
  }

  get mode(): CompareMode {
    return this.#selection.mode;
  }

  set mode(mode: CompareMode) {
    if (!isMode(mode)) throw new RangeError(`mode must be one of ${MODES.join(', ')}, got ${String(mode)}`);
    this.#select(setMode(this.#selection, mode));
  }

  get groupA(): readonly string[] {
    return this.#selection.groupA;
  }

  set groupA(ids: readonly string[]) {
    this.#select({ ...this.#selection, groupA: assertIds(ids, 'groupA') });
  }

  get groupB(): readonly string[] {
    return this.#selection.groupB;
  }

  set groupB(ids: readonly string[]) {
    this.#select({ ...this.#selection, groupB: assertIds(ids, 'groupB') });
  }

  /** Run compared against group A in Individual mode. */
  get selectedRun(): string | null {
    return this.#selection.run;
  }

  set selectedRun(runId: string | null) {
    if (runId !== null && typeof runId !== 'string') throw new TypeError('selectedRun must be a string or null');
    this.#select({ ...this.#selection, run: runId });
  }

  get order(): CompareOrder {
    return this.#order;
  }

  set order(order: CompareOrder) {
    if (!isOrder(order)) throw new RangeError(`order must be one of ${ORDERS.join(', ')}, got ${String(order)}`);
    this.#order = order;
    this.#update();
  }

  /** Seconds per value unit: 0.001 (default) for millisecond input, 1 for seconds. */
  get timeUnit(): number {
    return this.#unitSeconds;
  }

  set timeUnit(unit: number) {
    if (!Number.isFinite(unit) || unit <= 0) throw new RangeError(`timeUnit must be a positive finite number, got ${unit}`);
    this.#unitSeconds = unit;
    this.#update();
  }

  /** Singular word for a run in labels and messages ("order"). Reflects the `noun` attribute; default "run". */
  get noun(): string {
    return this.getAttribute('noun') ?? 'run';
  }

  set noun(noun: string) {
    this.setAttribute('noun', noun);
    this.#runSelect.innerHTML = renderRunOptionsHtml([...this.#matched.runs.values()], noun);
    this.#update();
  }

  get zoom(): number {
    return this.#zoom;
  }

  set zoom(zoom: number) {
    this.#applyZoom(zoom);
  }

  /** Source IDs of the lanes shown one row per event; other sources share one line, like a timeline track. */
  get openLanes(): readonly string[] {
    return [...this.#openLanes];
  }

  set openLanes(sources: readonly string[]) {
    this.#openLanes = new Set(assertIds(sources, 'openLanes'));
    this.#update();
  }

  /** Key of the highlighted row (an event row or a lane), or `null`. */
  get selectedRow(): string | null {
    return this.#selectedRow;
  }

  set selectedRow(key: string | null) {
    if (key !== null && typeof key !== 'string') throw new TypeError('selectedRow must be a string or null');
    this.#selectedRow = key;
    this.#paintSelection();
  }

  zoomIn(): void {
    this.#applyZoom(this.#zoom * ZOOM_STEP);
  }

  zoomOut(): void {
    this.#applyZoom(this.#zoom / ZOOM_STEP);
  }

  /** Fits the whole domain into the view. */
  fit(): void {
    this.#applyZoom(1);
  }

  /** Exchanges A and B: filters, bars and the direction of the change column. */
  swap(): void {
    this.#select(swapGroups(this.#selection));
  }

  #compose(): CompareLayout {
    return composeCompare(this.#matched, this.#selection, {
      order: this.#order,
      unitSeconds: this.#unitSeconds,
      noun: this.noun,
      groups: this.#groups,
      sources: this.#sources,
    });
  }

  #select(selection: CompareSelection): void {
    this.#selection = selection;
    this.#update();
  }

  #userSelect(selection: CompareSelection): void {
    this.#select(selection);
    this.#dispatchChange();
  }

  #update(): void {
    const layout = this.#compose();
    this.#layout = layout;
    const noun = this.noun;
    const renderOptions = { unitSeconds: this.#unitSeconds, noun };
    const $ = (selector: string): HTMLElement => this.#root.querySelector<HTMLElement>(selector)!;

    this.#rootElement.dataset.mode = layout.mode;
    this.#paintToolbar();
    this.#paintIssues([...this.#conflicts, ...layout.warnings]);
    $('[data-prompt]').textContent = layout.prompt ?? '';
    this.#rootElement.toggleAttribute('data-prompting', layout.prompt !== null);
    $('[data-columns]').innerHTML = renderColumnsHtml(layout.columns);

    this.#grid.style.setProperty('--min', String(layout.domain.min));
    this.#grid.style.setProperty('--span', String(layout.domain.max - layout.domain.min));
    this.#rows.innerHTML = renderRowsHtml(layout, { ...renderOptions, openLanes: this.#openLanes });
    this.#paintSelection();
    $('[data-sr-table]').innerHTML = renderTableHtml(layout, `${MODE_LABELS[layout.mode]}: ${noun} event timelines`);
    this.#tickWindow = null;
    this.#updateTicks();
    for (const group of ['a', 'b'] as const) this.#paintPicker(group);
  }

  #paintToolbar(): void {
    const { mode, run } = this.#selection;
    const layout = this.#layout;
    this.#root.querySelectorAll<HTMLInputElement>('[data-modes] input').forEach((input) => {
      input.checked = input.value === mode;
    });
    this.#runSelect.value = run !== null && this.#matched.runs.has(run) ? run : '';
    this.#orderSelect.value = this.#order;
    for (const name of ['a', 'b'] as const) {
      const prefix = groupPrefix(mode, name);
      const group = name === 'a' ? layout.a : layout.b;
      const ids = name === 'a' ? this.#selection.groupA : this.#selection.groupB;
      const button = this.#root.querySelector<HTMLElement>(`[data-cohort="${name}"]`)!;
      const label = group?.label ?? (ids.length === 0 ? 'none' : 'custom');
      const count = group?.runIds.length ?? new Set(ids).size;
      button.innerHTML = `${prefix === '' ? '' : `<b>${prefix}</b>`}<span>${escapeHtml(label)}</span><span data-count>${count}</span>`;
      button.title = `${groupTitle(mode, name)}: ${label}, ${count} ${this.noun}${count === 1 ? '' : 's'}`;
    }
  }

  #wirePicker(picker: HTMLElement): void {
    const group = picker.dataset.group as GroupName;
    const button = this.#root.querySelector<HTMLElement>(`[data-cohort="${group}"]`)!;
    placeUnder(picker, button);
    const filter = picker.querySelector<HTMLInputElement>('[data-picker-filter]')!;
    filter.addEventListener('input', () => {
      this.#filters[group] = filter.value;
      this.#paintPicker(group);
    });
    picker.addEventListener('change', (event) => {
      const input = event.target as HTMLInputElement;
      if (input.type !== 'checkbox') return;
      this.#setGroup(group, toggleRuns(this.#groupIds(group), [input.value], input.checked));
    });
    picker.addEventListener('click', (event) => {
      const target = event.target instanceof Element ? event.target : null;
      const preset = target?.closest<HTMLElement>('[data-preset]');
      if (preset) {
        const found = this.#groups.find((g) => g.id === preset.dataset.preset);
        if (found) this.#setGroup(group, found.runIds);
      } else if (target?.closest('[data-picker-all]')) {
        this.#setGroup(group, toggleRuns(this.#groupIds(group), this.#filteredRuns(group).map((run) => run.runId), true));
      } else if (target?.closest('[data-picker-none]')) {
        this.#setGroup(group, toggleRuns(this.#groupIds(group), this.#filteredRuns(group).map((run) => run.runId), false));
      }
    });
  }

  /** Only a warning icon in the toolbar while something is wrong; the list opens from it. */
  #paintIssues(issues: readonly string[]): void {
    const button = this.#root.querySelector<HTMLButtonElement>('[data-issues-button]')!;
    const popover = this.#root.querySelector<HTMLElement>('[data-issues]')!;
    const label = `${issues.length} issue${issues.length === 1 ? '' : 's'}`;
    button.hidden = issues.length === 0;
    button.title = label;
    button.setAttribute('aria-label', label);
    popover.querySelector('[data-issues-list]')!.innerHTML = renderWarningsHtml(issues);
    if (issues.length === 0 && popover.matches(':popover-open')) popover.hidePopover();
  }

  #groupIds(group: GroupName): readonly string[] {
    return group === 'a' ? this.#selection.groupA : this.#selection.groupB;
  }

  #setGroup(group: GroupName, ids: readonly string[]): void {
    this.#userSelect(group === 'a' ? { ...this.#selection, groupA: ids } : { ...this.#selection, groupB: ids });
  }

  #filteredRuns(group: GroupName): CompareRun[] {
    const query = this.#filters[group].trim().toLowerCase();
    const runs = [...this.#matched.runs.values()];
    return query === '' ? runs : runs.filter((run) => `${run.label ?? ''} ${run.runId}`.toLowerCase().includes(query));
  }

  // The list keeps its scroll position: only its content is replaced
  #paintPicker(group: GroupName): void {
    const picker = this.#root.querySelector<HTMLElement>(`#picker-${group}`)!;
    const ids = this.#groupIds(group);
    const selected = new Set(ids);
    const otherName = group === 'a' ? 'B' : 'A';
    const other = this.#selection.mode === 'groups' ? { name: otherName, ids: new Set(this.#groupIds(group === 'a' ? 'b' : 'a')) } : null;
    picker.querySelector('[data-picker-title]')!.textContent = groupTitle(this.#selection.mode, group);
    picker.setAttribute('aria-label', groupTitle(this.#selection.mode, group));
    picker.querySelector('[data-picker-count]')!.textContent = `${selected.size} of ${this.#matched.runs.size} selected`;
    picker.querySelector('[data-presets]')!.innerHTML = renderPresetsHtml(
      this.#groups.map((g) => ({ id: g.id, label: g.label, count: new Set(g.runIds).size, active: sameIds(g.runIds, selected) })),
    );
    const list = picker.querySelector<HTMLElement>('[data-picker-list]')!;
    const scrollTop = list.scrollTop;
    list.innerHTML = renderPickerListHtml(this.#filteredRuns(group), selected, other);
    list.scrollTop = scrollTop;
  }

  #onRowsKeydown(event: KeyboardEvent): void {
    const row = event.target instanceof HTMLElement && event.target.matches('[data-row]') ? event.target : null;
    if (row === null) return;
    const lane = row.dataset.lane;
    const open = lane !== undefined && this.#openLanes.has(lane);
    if (event.key === ' ' || (lane === undefined && event.key === 'Enter')) {
      event.preventDefault();
      this.#selectRow(row.dataset.key === this.#selectedRow ? null : row.dataset.key!);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      this.#toggleLane(lane!);
    } else if (event.key === 'Escape' && this.#selectedRow !== null) {
      event.preventDefault();
      this.#selectRow(null);
    } else if (lane !== undefined && (event.key === 'ArrowRight' ? !open : event.key === 'ArrowLeft' && open)) {
      event.preventDefault();
      this.#toggleLane(lane);
    } else if (lane === undefined && event.key === 'ArrowLeft' && row.hasAttribute('data-child')) {
      event.preventDefault();
      const key = this.#layout.rows.find((r) => r.key === row.dataset.key)?.sourceId;
      if (key !== undefined) this.#rows.querySelector<HTMLElement>(`[data-row][data-lane="${CSS.escape(key)}"]`)?.focus();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const rows = [...this.#rows.querySelectorAll<HTMLElement>('[data-row]')];
      rows[rows.indexOf(row) + (event.key === 'ArrowDown' ? 1 : -1)]?.focus();
    }
  }

  #selectRow(key: string | null): void {
    this.#selectedRow = key;
    this.#paintSelection();
    this.dispatchEvent(new CustomEvent<RowSelectEventDetail>('rowselect', { detail: { row: key }, bubbles: true, composed: true }));
  }

  /** Only toggles an attribute: no re-render, so focus and scroll stay. */
  #paintSelection(): void {
    for (const row of this.#rows.querySelectorAll<HTMLElement>('[data-row]')) {
      row.toggleAttribute('data-selected', row.dataset.key === this.#selectedRow);
    }
  }

  #toggleLane(source: string): void {
    const open = !this.#openLanes.has(source);
    this.#openLanes = new Set(open ? [...this.#openLanes, source] : [...this.#openLanes].filter((id) => id !== source));
    this.#update();
    this.dispatchEvent(new CustomEvent<LaneToggleEventDetail>('lanetoggle', { detail: { source, open }, bubbles: true, composed: true }));
    this.#rows.querySelector<HTMLElement>(`[data-row][data-lane="${CSS.escape(source)}"]`)?.focus({ preventScroll: true });
  }

  #dispatchChange(): void {
    const { mode, groupA, groupB, run } = this.#selection;
    this.dispatchEvent(
      new CustomEvent<CompareChangeEventDetail>('comparechange', {
        detail: { mode, groupA, groupB, run, order: this.#order },
        bubbles: true,
        composed: true,
      }),
    );
  }

  /** Visible part of the plot column, in px: the chart minus the sticky label and value columns. */
  #plotViewport(): { left: number; width: number } {
    const head = this.#root.querySelector<HTMLElement>('[data-head-label]')!;
    const cells = this.#root.querySelector<HTMLElement>('[data-head-cells]')!;
    // On narrow screens the value columns scroll with the plot instead of covering it
    const pinned = getComputedStyle(this.#grid).getPropertyValue('--cells-pinned').trim() === '0' ? 0 : cells.offsetWidth;
    const width = Math.min(this.#ruler.offsetWidth - this.#chart.scrollLeft, this.#chart.clientWidth - head.offsetWidth - pinned);
    return { left: this.#chart.scrollLeft, width: Math.max(0, width) };
  }

  /** @param anchorPx x in the visible plot that keeps its time in place (the pointer); the centre by default */
  #applyZoom(requested: number, anchorPx?: number): void {
    const { left, width } = this.#plotViewport();
    const zoom = clampZoom(requested, 1, width > 0 ? maxZoomFor(width) : Number.POSITIVE_INFINITY);
    if (zoom !== this.#zoom) {
      const before = { offset: left, viewport: width, content: this.#ruler.getBoundingClientRect().width };
      this.#zoom = zoom;
      this.#grid.style.setProperty('--zoom', String(zoom));
      if (before.content > 0) this.#chart.scrollLeft = anchoredScroll(before, this.#ruler.getBoundingClientRect().width, anchorPx);
    }
    this.#zoomOut.disabled = this.#zoom <= 1;
    this.#fit.disabled = this.#zoom <= 1;
    this.#zoomIn.disabled = width > 0 && this.#zoom >= maxZoomFor(width);
    this.#tickWindow = null;
    this.#updateTicks();
  }

  #onScroll(): void {
    this.#updateTicks();
  }

  #onWheel(event: WheelEvent): void {
    if (event.ctrlKey || event.metaKey) return; // zoom (see listenPinchZoom)
    const chart = this.#chart;
    if (chart.scrollWidth <= chart.clientWidth) return;
    const delta = horizontalWheelDelta(event, chart.clientWidth);
    if (delta === 0) return;
    event.preventDefault();
    chart.scrollLeft += delta;
  }

  /**
   * Ruler ticks and grid lines at a round step for the current pixel width. Only the visible range plus one viewport on
   * each side gets tick labels; grid lines are a repeating gradient, so they cost nothing.
   */
  #updateTicks(): void {
    const plotPx = this.#ruler.offsetWidth;
    const { domain } = this.#layout;
    const span = domain.max - domain.min;
    const { left, width } = this.#plotViewport();
    if (plotPx === 0 || this.#layout.rows.length === 0) {
      this.#ruler.replaceChildren();
      return;
    }
    const step = tickStep(span, plotPx, MIN_TICK_SPACING_PX, this.#unitSeconds);
    const toTime = (px: number): number => domain.min + (px / plotPx) * span;
    if (coversVisible(this.#tickWindow, step, toTime(left), toTime(left + width))) return;
    const window = { step, from: toTime(left - width), to: toTime(left + 2 * width) };
    this.#tickWindow = window;
    const ticks = ticksBetween(Math.max(domain.min, window.from), Math.min(domain.max, window.to), step);
    this.#ruler.innerHTML = renderTicksHtml(ticks, domain, this.#unitSeconds, (TICK_LABEL_PX / plotPx) * span);
    const firstLine = Math.ceil(domain.min / step - 1e-9) * step;
    this.#grid.style.setProperty('--grid-offset', `${((firstLine - domain.min) / span) * 100}%`);
    this.#grid.style.setProperty('--grid-step', `${(step / span) * 100}%`);
  }
}

/** Top layer: placed under its button by hand, since anchor positioning isn't available everywhere. */
function placeUnder(popover: HTMLElement, button: HTMLElement): void {
  popover.addEventListener('beforetoggle', (event) => {
    if ((event as ToggleEvent).newState !== 'open') return;
    const rect = button.getBoundingClientRect();
    popover.style.top = `${rect.bottom + 4}px`;
    popover.style.left = `${Math.max(8, Math.min(rect.left, innerWidth - 340))}px`;
  });
}

/** "A" and "B" only where there are two groups; elsewhere the single group needs no name. */
function groupPrefix(mode: CompareMode, group: GroupName): string {
  return mode === 'groups' ? group.toUpperCase() : '';
}

function groupTitle(mode: CompareMode, group: GroupName): string {
  const prefix = groupPrefix(mode, group);
  return prefix === '' ? 'Group' : `Group ${prefix}`;
}

function assertIds(ids: readonly string[], name: string): readonly string[] {
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) throw new TypeError(`${name} must be an array of IDs`);
  return [...ids];
}

function sameIds(ids: readonly string[], selected: ReadonlySet<string>): boolean {
  const set = new Set(ids);
  return set.size === selected.size && [...set].every((id) => selected.has(id));
}

export function defineTimelineCompareElement(tagName: string = TIMELINE_COMPARE_TAG_NAME): void {
  defineElement(tagName, TimelineCompareElement);
}

declare global {
  interface HTMLElementTagNameMap {
    [TIMELINE_COMPARE_TAG_NAME]: TimelineCompareElement;
  }

  interface HTMLElementEventMap {
    comparechange: CustomEvent<CompareChangeEventDetail>;
    lanetoggle: CustomEvent<LaneToggleEventDetail>;
    rowselect: CustomEvent<RowSelectEventDetail>;
  }
}
