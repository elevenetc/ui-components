// Goes into an inline style: anything that could end the declaration would leak into other properties
export function isSafeCssColor(color: unknown): color is string {
  return typeof color === 'string' && color.trim() !== '' && !/[;{}]/.test(color);
}
