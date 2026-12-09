import { useState } from 'react'

/**
 * Render a long list in steps: the first `step` items, then more on request.
 * Keeps typing and dragging quick on boards and lists with hundreds of items.
 */
export function useIncrementalList<T>(items: T[], step = 50) {
  const [limit, setLimit] = useState(step)
  const visible = items.length > limit ? items.slice(0, limit) : items
  return {
    visible,
    hidden: items.length - visible.length,
    showMore: () => setLimit((l) => l + step * 2),
  }
}
