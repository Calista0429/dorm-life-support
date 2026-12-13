import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { createQueryClient } from '../api/queryClient'
import { AuthProvider } from '../auth/AuthProvider'
import { AuthContext, type AuthContextValue } from '../auth/authContext'
import { ToastProvider } from '../components/ui/Toast'
import { me } from './fixtures'
import { RoomProbe } from './RoomProbe'

const auth: AuthContextValue = {
  me,
  loading: false,
  error: null,
  expired: false,
  retry: () => {},
  login: async () => {},
  loginWithToken: async () => {},
  logout: () => {},
}

/** Renders `ui` at `route` under `path`, with the real QueryClient policy, a router and a signed-in user. */
export function renderApp(
  ui: ReactElement,
  { route = '/rooms/1' as string | { pathname: string; state?: unknown }, path = '/rooms/:roomId/*', queryClient = createQueryClient() } = {},
): { queryClient: QueryClient } & ReturnType<typeof render> {
  const result = render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={[route]}>
          <Routes>
            <Route path={path} element={ui} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  )
  return { queryClient, ...result }
}

/** Renders the real providers (auth, toast, query) with the auth routes and a room probe, starting at `route`. */
export function renderAuthRoutes(
  route: string,
  { login, join, root }: { login: ReactElement; join: ReactElement; root: ReactElement },
  queryClient = createQueryClient(),
) {
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={login} />
              <Route path="/join" element={join} />
              <Route path="/rooms/:roomId/*" element={<RoomProbe />} />
              <Route path="*" element={root} />
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
