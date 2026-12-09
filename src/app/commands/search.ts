/**
 * How well `text` matches the query: 0 = no match. Every word of the query must appear.
 * A match at the start of the text beats one at the start of a word, which beats one inside a word.
 */
export function matchScore(text: string, query: string): number {
  const q = query.trim().toLowerCase()
  if (!q) return 1
  const t = text.toLowerCase()
  const words = q.split(/\s+/)
  if (!words.every((w) => t.includes(w))) return 0
  if (t.startsWith(q)) return 4
  if (t.includes(q)) return new RegExp(`(^|[^a-z0-9])${escapeRegExp(q)}`).test(t) ? 3 : 2
  return 1
}

export function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Best matches first, ties kept in their original order. */
export function rank<T>(items: T[], query: string, text: (item: T) => string, limit: number): T[] {
  return items
    .map((item, i) => ({ item, i, s: matchScore(text(item), query) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.item)
}

/** Strip characters that have meaning in a PostgREST filter, for a safe ilike search. */
export function cleanForFilter(q: string): string {
  return q
    .replace(/[%_,()*\\"'.:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
}
