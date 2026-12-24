export type CompareMode = 'individual' | 'groups' | 'aggregate';

/** Toolbar order. */
export const MODES: readonly CompareMode[] = ['individual', 'groups', 'aggregate'];

export const MODE_LABELS: Readonly<Record<CompareMode, string>> = {
  individual: 'Individual vs group',
  groups: 'Group vs group',
  aggregate: 'Aggregate',
};

export function isMode(value: unknown): value is CompareMode {
  return MODES.includes(value as CompareMode);
}

export interface CompareSelection {
  mode: CompareMode;
  groupA: readonly string[];
  groupB: readonly string[];
  /** Selected run of the Individual mode. */
  run: string | null;
}

export const DEFAULT_SELECTION: CompareSelection = { mode: 'aggregate', groupA: [], groupB: [], run: null };

/** Entering Group vs group with an empty B starts B as a copy of A, so the user only edits what changed. */
export function setMode(selection: CompareSelection, mode: CompareMode): CompareSelection {
  const groupB = mode === 'groups' && selection.groupB.length === 0 ? selection.groupA : selection.groupB;
  return { ...selection, mode, groupB };
}

export function swapGroups(selection: CompareSelection): CompareSelection {
  return { ...selection, groupA: selection.groupB, groupB: selection.groupA };
}

/** Toggles IDs in a group, keeping the group's order and appending new ones. */
export function toggleRuns(group: readonly string[], runIds: readonly string[], selected: boolean): readonly string[] {
  const without = group.filter((id) => !runIds.includes(id));
  return selected ? [...without, ...runIds.filter((id) => !without.includes(id))] : without;
}
