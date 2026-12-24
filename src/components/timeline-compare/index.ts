export {
  assertValidGroups,
  assertValidSources,
  normalizeRuns,
  type CompareGroup,
  type CompareRun,
  type CompareSource,
  type CompareSpan,
  type NormalizedRuns,
} from './model.ts';
export { laneKey, laneObservation, matchRuns, observe, rowKey, type CompareLane, type CompareRow, type MatchedRuns, type Observation } from './matching.ts';
export { computeStats, quantile, type Stats } from './stats.ts';
export { summarizeRow, type RowSummary } from './summary.ts';
export {
  compareToMedian,
  composeCompare,
  resolveGroup,
  runLabel,
  type Cell,
  type CompareLayout,
  type CompareOptions,
  type LaneLayout,
  type ResolvedGroup,
  type RowLayout,
  withArticle,
} from './compare.ts';
export { isOrder, ORDER_LABELS, orderRows, ORDERS, type CompareOrder } from './order.ts';
export {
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
export { fitDomain, ticksBetween, type Domain } from './scale.ts';
export { DASH, formatAxis, formatPercent, formatSigned, formatValue } from './format.ts';
export {
  defineTimelineCompareElement,
  TIMELINE_COMPARE_TAG_NAME,
  TimelineCompareElement,
  type CompareChangeEventDetail,
  type LaneToggleEventDetail,
  type RowSelectEventDetail,
} from './element.ts';
