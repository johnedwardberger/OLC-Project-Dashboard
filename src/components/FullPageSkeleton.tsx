import { Skeleton } from './ui/skeleton'

export function FullPageSkeleton() {
  return (
    <div className="flex h-full" aria-busy="true" aria-label="Loading">
      <div className="hidden w-[232px] shrink-0 bg-navy md:block" />
      <div className="flex flex-1 flex-col gap-6 p-8">
        <Skeleton className="h-9 w-72" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
        <Skeleton className="h-64" />
      </div>
    </div>
  )
}

export function PageSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-24" />
      <Skeleton className="h-48" />
    </div>
  )
}
