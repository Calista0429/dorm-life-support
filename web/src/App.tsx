import { QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { createQueryClient } from './api/queryClient'
import { AuthProvider } from './auth/AuthProvider'
import { useAuth } from './auth/authContext'
import { RequireAuth } from './auth/RequireAuth'
import { AppShell } from './components/layout/AppShell'

const queryClient = createQueryClient()
// Development-only preview route; `import.meta.env.DEV` is a build-time constant, so this is dropped from production.
const StatesGallery = import.meta.env.DEV ? lazy(() => import('./dev/StatesGallery')) : null

// Placeholders: real pages arrive in tasks 15-21.
function LoginPage() {
  return <main className="p-8 text-ink">Sign in</main>
}
function PagePlaceholder() {
  return null
}
function RoomRedirect() {
  const { me } = useAuth()
  const first = me?.rooms[0]
  return first ? <Navigate to={`/rooms/${first.roomId}`} replace /> : null
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            {StatesGallery && (
              <Route
                path="/dev/states"
                element={
                  <Suspense>
                    <StatesGallery />
                  </Suspense>
                }
              />
            )}
            <Route element={<RequireAuth />}>
              <Route path="/rooms/:roomId" element={<AppShell />}>
                <Route index element={<PagePlaceholder />} />
                <Route path="*" element={<PagePlaceholder />} />
              </Route>
              <Route path="*" element={<RoomRedirect />} />
            </Route>
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  )
}
