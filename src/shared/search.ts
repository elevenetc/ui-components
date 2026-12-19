/** Case-insensitive, surrounding whitespace ignored; an empty result means no search is active. */
export function normalizeQuery(query: string): string {
  return query.trim().toLocaleLowerCase();
}
