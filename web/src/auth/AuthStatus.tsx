import { Button } from '../components/ui/Button'
import { Panel } from '../components/ui/Panel'

export function AuthLoading() {
  return (
    <div role="status" className="flex min-h-screen items-center justify-center text-sm text-muted">
      Loading…
    </div>
  )
}

/** Shown when GET /api/me fails for a reason other than an expired session. */
export function AuthError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <Panel className="flex w-full max-w-[436px] flex-col gap-2 px-[22px] pt-[19px] pb-[22px]">
        <h2 className="text-[19px] leading-[29px] font-bold text-ink">Could not load your account</h2>
        <p className="text-sm text-muted">Check your connection. Nothing was changed.</p>
        <Button variant="secondary" onClick={onRetry} className="mt-4 w-full">
          Try again
        </Button>
      </Panel>
    </div>
  )
}
