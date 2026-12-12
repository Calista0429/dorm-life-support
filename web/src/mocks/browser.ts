import { setupWorker } from 'msw/browser'
import { token } from '../auth/token'
import { handlers } from '../test/handlers'

/** Dev-only: serve the test fixtures from the browser so pages can be developed and screenshotted without the backend. */
export async function startMocks(): Promise<void> {
  if (!token.get()) token.set('dev-mock-token')
  await setupWorker(...handlers).start({ onUnhandledFrame: 'bypass', quiet: true })
}
