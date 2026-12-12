import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { resetMockState } from './handlers'
import { server } from './server'

// jsdom lacks ResizeObserver, which Radix popper-based components (Tooltip, Select, Popover) use.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

// Radix Select scrolls the highlighted option into view when it opens; jsdom has no layout.
Element.prototype.scrollIntoView ??= () => {}

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => {
  cleanup()
  server.resetHandlers()
  resetMockState()
  localStorage.clear()
  sessionStorage.clear()
})
afterAll(() => server.close())
