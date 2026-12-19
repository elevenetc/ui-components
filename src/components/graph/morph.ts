// Attributes that identify an element across renders, so a reordered edge (muted ones are painted first) is moved
// rather than rewritten into its neighbour
const KEY_ATTRIBUTES = ['data-node', 'data-edge', 'data-edge-label', 'data-group'] as const;

function keyOf(element: Element): string | null {
  for (const name of KEY_ATTRIBUTES) {
    const value = element.getAttribute(name);
    if (value !== null) return `${element.tagName}:${name}=${value}`;
  }
  return null;
}

/**
 * Renders `html` into `container` by patching the elements already there instead of replacing them.
 * Replacing would restart every element from its final style, so state changes (e.g. a node becoming muted) would jump
 * instead of running their CSS transitions.
 */
export function morphInnerHtml(container: Element, html: string): void {
  const template = document.createElement('template');
  template.innerHTML = html;
  morphChildren(container, template.content);
}

function morphChildren(current: Element, next: Element | DocumentFragment): void {
  // Leaves hold only text (labels, titles); elements with children hold only elements, so text is not diffed there
  if (next.childElementCount === 0) {
    if (current.childElementCount > 0 || current.textContent !== next.textContent) {
      current.textContent = next.textContent;
    }
    return;
  }
  if (current.childElementCount === 0) current.textContent = '';
  const keyed = new Map<string, Element>();
  for (const child of current.children) {
    const key = keyOf(child);
    if (key !== null) keyed.set(key, child);
  }
  const nextChildren = [...next.children];
  nextChildren.forEach((nextChild, index) => {
    const key = keyOf(nextChild);
    const atIndex = current.children[index];
    const match =
      key !== null ? keyed.get(key) : atIndex !== undefined && keyOf(atIndex) === null && atIndex.tagName === nextChild.tagName ? atIndex : undefined;
    if (match === undefined) {
      current.insertBefore(nextChild, atIndex ?? null);
      return;
    }
    if (key !== null) keyed.delete(key);
    morphAttributes(match, nextChild);
    morphChildren(match, nextChild);
    if (match !== atIndex) current.insertBefore(match, atIndex ?? null);
  });
  while (current.children.length > nextChildren.length) current.lastElementChild!.remove();
}

function morphAttributes(current: Element, next: Element): void {
  for (const { name } of [...current.attributes]) {
    if (!next.hasAttribute(name)) current.removeAttribute(name);
  }
  for (const { name, value } of next.attributes) {
    if (current.getAttribute(name) !== value) current.setAttribute(name, value);
  }
}
