import { QueryCache, QueryClient } from '@tanstack/react-query'
import { isConnectionError, syncStatus } from '../lib/syncStatus'

export function createQueryClient(): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({
      onSuccess: () => syncStatus.success(),
      onError: (error) => syncStatus.failure(error),
    }),
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: true,
        refetchInterval: 60_000,
        // Retry once, and only when the failure may be transient (network or 5xx); never for 4xx.
        retry: (failureCount, error) => failureCount < 1 && isConnectionError(error),
      },
    },
  })
}
