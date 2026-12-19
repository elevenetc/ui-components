export interface HorizontalRect {
  left: number;
  right: number;
}

/**
 * Returns a measurer of horizontal rects relative to `container`, in CSS px.
 * getBoundingClientRect is in visual px (ancestor zoom/transform scale it), while layout values are CSS px.
 */
export function measureWithin(container: HTMLElement): (element: HTMLElement) => HorizontalRect {
  const containerRect = container.getBoundingClientRect();
  const scale = containerRect.width / container.offsetWidth || 1;
  return (element) => {
    const rect = element.getBoundingClientRect();
    return { left: (rect.left - containerRect.left) / scale, right: (rect.right - containerRect.left) / scale };
  };
}
