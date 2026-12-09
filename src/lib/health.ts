export type Health = 'on_track' | 'at_risk' | 'off_track'

export const HEALTH_OPTIONS: { value: Health; label: string }[] = [
  { value: 'on_track', label: 'On track' },
  { value: 'at_risk', label: 'At risk' },
  { value: 'off_track', label: 'Off track' },
]

export function healthLabel(h: Health | string | null | undefined): string {
  return HEALTH_OPTIONS.find((o) => o.value === h)?.label ?? 'No status'
}

/** Tailwind classes for health text, tint and dot (section 11 tokens). */
export const healthStyles: Record<Health, { text: string; tint: string; border: string; dot: string }> = {
  on_track: { text: 'text-on-track', tint: 'bg-on-track-tint', border: 'border-on-track/30', dot: 'bg-strip-green' },
  at_risk: { text: 'text-at-risk', tint: 'bg-at-risk-tint', border: 'border-at-risk/30', dot: 'bg-strip-amber' },
  off_track: { text: 'text-off-track', tint: 'bg-off-track-tint', border: 'border-off-track/30', dot: 'bg-strip-red' },
}
