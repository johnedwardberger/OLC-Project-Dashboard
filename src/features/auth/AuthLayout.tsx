import { BrandMark } from '@/components/BrandMark'

/** Centered card used by every sign-in related screen. */
export function AuthLayout({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center bg-page px-4 py-12">
      <div className="mb-8 flex items-center gap-3">
        <BrandMark />
        <span className="font-serif text-lg font-bold text-ink">OLC Project Dashboard</span>
      </div>
      <main className="w-full max-w-[400px] rounded border border-border bg-surface p-8">
        <h1 className="font-serif text-2xl font-normal text-ink">{title}</h1>
        <div aria-hidden="true" className="mt-2 mb-6 h-px w-12 bg-brass" />
        {subtitle ? <p className="-mt-2 mb-6 text-sm text-muted">{subtitle}</p> : null}
        {children}
      </main>
    </div>
  )
}
