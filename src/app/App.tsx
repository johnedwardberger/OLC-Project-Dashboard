import { Suspense, useMemo } from 'react'
import { RouterProvider } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import { queryClient } from '@/lib/query-client'
import { AuthProvider } from '@/features/auth/AuthProvider'
import { FullPageSkeleton } from '@/components/FullPageSkeleton'
import type { AuthLinkResult } from '@/lib/auth-redirect'
import { buildRouter } from './router'

export function App({ authLink }: { authLink: AuthLinkResult | null }) {
  const router = useMemo(() => buildRouter(authLink?.route, authLink?.error), [authLink])
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Suspense fallback={<FullPageSkeleton />}>
          <RouterProvider router={router} />
        </Suspense>
      </AuthProvider>
      <Toaster
        position="bottom-right"
        toastOptions={{
          className: '!rounded !border !border-border !bg-surface !text-ink !font-sans !shadow-none',
        }}
      />
    </QueryClientProvider>
  )
}
