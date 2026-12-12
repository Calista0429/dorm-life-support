import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { createQueryClient } from '../api/queryClient'
import { AuthContext, type AuthContextValue } from '../auth/authContext'
import { me } from './fixtures'

const auth: AuthContextValue = {
  me,
  loading: false,
  login: async () => {},
  loginWithToken: async () => {},
  logout: () => {},
}

/** Renders `ui` at `route` under `path`, with the real QueryClient policy, a router and a signed-in user. */
export function renderApp(
  ui: ReactElement,
  { route = '/rooms/1', path = '/rooms/:roomId/*', queryClient = createQueryClient() } = {},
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
