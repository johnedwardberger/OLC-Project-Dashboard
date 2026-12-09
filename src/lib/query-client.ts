import { QueryClient } from '@tanstack/react-query'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Realtime updates refresh changed data as it happens, so cached data can be reused for longer.
      staleTime: 2 * 60_000,
      refetchOnWindowFocus: true,
      retry: 1,
    },
  },
})
