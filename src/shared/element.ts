const canAdoptStyleSheets =
  typeof CSSStyleSheet !== 'undefined' &&
  'replaceSync' in CSSStyleSheet.prototype &&
  'adoptedStyleSheets' in ShadowRoot.prototype;

// One parsed sheet per component stylesheet, shared by every instance
const sheets = new Map<string, CSSStyleSheet>();

function getSheet(css: string): CSSStyleSheet {
  let sheet = sheets.get(css);
  if (sheet === undefined) {
    sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    sheets.set(css, sheet);
  }
  return sheet;
}

/**
 * Opens (or reuses a server-rendered) shadow root, applies the component stylesheet and renders the static shell.
 * Falls back to an inline <style> where adoptedStyleSheets is unavailable.
 */
export function createShadowRoot(host: HTMLElement, css: string, shellHtml: string): ShadowRoot {
  const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
  if (canAdoptStyleSheets) {
    root.adoptedStyleSheets = [getSheet(css)];
    root.innerHTML = shellHtml;
  } else {
    root.innerHTML = `<style>${css}</style>${shellHtml}`;
  }
  return root;
}

/**
 * Properties assigned before the element was defined are own properties that shadow the class setters.
 * Call from connectedCallback to re-assign them through the setters.
 */
export function upgradeProperties<T extends HTMLElement>(element: T, properties: readonly (keyof T & string)[]): void {
  properties.forEach((property) => {
    if (!Object.hasOwn(element, property)) return;
    const value = element[property];
    delete element[property];
    element[property] = value;
  });
}

/** Idempotent customElements.define: safe to call from every entry point. */
export function defineElement(tagName: string, constructor: CustomElementConstructor): void {
  if (customElements.get(tagName) === undefined) {
    customElements.define(tagName, constructor);
  }
}
