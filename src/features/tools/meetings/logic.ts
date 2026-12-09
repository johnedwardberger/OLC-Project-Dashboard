/** "Ann, Bob; ann" -> ["Ann", "Bob"] */
export function parseAttendees(value: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of value.split(/[,;\n]/)) {
    const name = raw.trim().replace(/\s+/g, ' ').slice(0, 120)
    if (name && !seen.has(name.toLowerCase())) {
      seen.add(name.toLowerCase())
      out.push(name)
    }
  }
  return out.slice(0, 100)
}
