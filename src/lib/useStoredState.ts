import { useState } from 'react'

/** Choices remembered in this browser only (localStorage). Storage errors just mean nothing is remembered. */

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Private browsing or storage full: the choice just isn't remembered.
  }
}

/** A yes/no choice. */
export function useStoredFlag(key: string, fallback: boolean): [boolean, (v: boolean) => void] {
  const [value, setValue] = useState(() => {
    const v = read(key)
    return v === null ? fallback : v === '1'
  })
  return [
    value,
    (v: boolean) => {
      setValue(v)
      write(key, v ? '1' : '0')
    },
  ]
}

/** A set of strings, such as which sectors are collapsed. `toggle(item, on)` adds or removes one. */
export function useStoredSet(key: string): [Set<string>, (item: string, on: boolean) => void] {
  const [set, setSet] = useState<Set<string>>(() => {
    try {
      const v: unknown = JSON.parse(read(key) ?? '[]')
      return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
    } catch {
      return new Set()
    }
  })
  const toggle = (item: string, on: boolean) =>
    setSet((prev) => {
      if (prev.has(item) === on) return prev
      const next = new Set(prev)
      if (on) next.add(item)
      else next.delete(item)
      write(key, JSON.stringify([...next]))
      return next
    })
  return [set, toggle]
}
