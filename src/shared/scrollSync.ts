export interface ScrollSync {
  /** Replaces the synced scrollers, e.g. after bars were re-rendered. */
  setElements(elements: readonly HTMLElement[]): void;
  scrollTo(scrollLeft: number): void;
}

/**
 * Keeps any number of horizontal scrollers at the same scrollLeft.
 * Scroll events are async, so events caused by our own writes are recognised by their expected value and ignored;
 * otherwise a stale queued event could undo a newer scroll.
 */
export function createScrollSync(): ScrollSync {
  let elements: readonly HTMLElement[] = [];
  const expected = new Map<HTMLElement, number>();

  const write = (element: HTMLElement, scrollLeft: number): void => {
    if (element.scrollLeft === scrollLeft) return; // no event will fire
    element.scrollLeft = scrollLeft;
    expected.set(element, element.scrollLeft); // read back: the browser clamps and rounds
  };

  const onScroll = (event: Event): void => {
    const source = event.currentTarget as HTMLElement;
    const own = expected.get(source);
    expected.delete(source);
    if (own === source.scrollLeft) return;
    elements.forEach((target) => {
      if (target !== source) write(target, source.scrollLeft);
    });
  };

  return {
    setElements(next) {
      elements.forEach((element) => element.removeEventListener('scroll', onScroll));
      expected.clear();
      elements = next;
      elements.forEach((element) => element.addEventListener('scroll', onScroll, { passive: true }));
    },
    scrollTo(scrollLeft) {
      elements.forEach((element) => write(element, scrollLeft));
    },
  };
}
