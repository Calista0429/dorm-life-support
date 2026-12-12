import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'

async function enableMocking() {
  // Dev-only and opt-in; this branch is removed from production builds.
  if (import.meta.env.DEV && import.meta.env.VITE_USE_MSW === 'true') {
    const { startMocks } = await import('./mocks/browser')
    await startMocks()
  }
}

void enableMocking().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
