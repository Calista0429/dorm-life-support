import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { syncStatus } from '../lib/syncStatus'

export function createQueryClient(): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({
      onSuccess: () => syncStatus.success(),
      onError: () => syncStatus.failure(),
    }),
    mutationCache: new MutationCache(),
    defaultOptions: {
      queries: { refetchOnWindowFocus: true, refetchInterval: 60_000, retry: 1 },
    },
  })
}
