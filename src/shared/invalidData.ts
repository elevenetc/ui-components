export const INVALID_DATA_HTML = `<div data-invalid-message role="status">Invalid data</div>`;

export type ApplyData = (property: string, apply: () => void) => void;

/**
 * Data setters run through the returned function. A validation error is not thrown at the caller: it is logged with
 * the full message, and `marker` gets `data-invalid`, so the component shows a generic notice instead of the content.
 * `controls` become `inert`: unlike `disabled`, it doesn't fight the elements' own enabled state (e.g. zoom limits).
 * The previous state is kept. The notice stays until every property that failed is set again with valid data.
 */
export function createApplyData(host: HTMLElement, marker: HTMLElement, controls: readonly HTMLElement[]): ApplyData {
  const invalid = new Set<string>();
  return (property, apply) => {
    try {
      apply();
      invalid.delete(property);
    } catch (error) {
      invalid.add(property);
      console.error(`<${host.localName}> ${property}: invalid data, the previous value is kept.`, error);
    }
    marker.toggleAttribute('data-invalid', invalid.size > 0);
    controls.forEach((control) => {
      control.inert = invalid.size > 0;
    });
  };
}
