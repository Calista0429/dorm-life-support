import { Link, useParams, useSearchParams } from 'react-router'
import { usePurchases } from '../../api/hooks/usePurchases'
import { StateCard } from '../../components/states/StateCard'
import { Button, buttonClass } from '../../components/ui/Button'
import { Panel } from '../../components/ui/Panel'
import { PurchaseCard } from './PurchaseCard'

const PAGE_SIZE = 10

/** Shared purchases: expenses that have item lines, as cards (Figma 16:1490). */
export function PurchasesPage() {
  const roomId = Number(useParams().roomId)
  const [params, setParams] = useSearchParams()
  const rawPage = Number(params.get('page'))
  const page = Number.isSafeInteger(rawPage) && rawPage >= 1 ? rawPage : 1
  const list = usePurchases(roomId, page, PAGE_SIZE)

  const newPath = `/rooms/${roomId}/expenses/new?purchase=1`
  const goTo = (p: number) => {
    const next = new URLSearchParams(params)
    if (p === 1) next.delete('page')
    else next.set('page', String(p))
    setParams(next)
  }

  if (list.isError && !list.data) return <StateCard preset="loadFailed" onAction={() => void list.refetch()} />
  if (!list.data)
    return <div role="status" aria-label="Loading purchases" className="h-[400px] animate-pulse rounded-panel bg-gray" />

  const { total, records } = list.data
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const from = (page - 1) * PAGE_SIZE + 1
  const count = total <= PAGE_SIZE ? `${total} ${total === 1 ? 'purchase' : 'purchases'}` : `Showing ${from}–${Math.min(page * PAGE_SIZE, total)} of ${total}`

  return (
    <div>
      <header className="relative mb-[29px]">
        <h1 className="text-[30px] leading-[45px] font-bold text-ink">Shared purchases</h1>
        <p className="mt-1 text-sm leading-[21px] text-muted">Things bought for the room, with every item and who has paid.</p>
        <Link to={newPath} className={buttonClass('primary', 'absolute top-[7px] right-0 w-40')}>
          Record a purchase
        </Link>
      </header>

      {total === 0 ? (
        <Panel className="flex flex-col items-start gap-3 px-[23px] py-8">
          <h2 className="text-[19px] leading-[29px] font-bold text-ink">No purchases yet</h2>
          <p className="text-sm leading-[21px] text-muted">Record what you bought and split it with the room.</p>
          <Link to={newPath} className={buttonClass('soft', 'mt-2 w-40')}>
            Record a purchase
          </Link>
        </Panel>
      ) : records.length === 0 ? (
        <Button variant="ghost" onClick={() => goTo(1)} className="h-auto! px-0">
          Go to the first page
        </Button>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-6">
            {records.map((p) => (
              <PurchaseCard key={p.expenseId} roomId={roomId} purchase={p} />
            ))}
          </div>
          <div className="flex items-center justify-between pt-6">
            <p className="text-[13px] leading-5 text-muted">{count}</p>
            <nav aria-label="Pagination" className="flex items-center gap-3">
              {page > 1 && (
                <Button variant="secondary" className="h-9! w-[72px] text-[13px] font-normal text-muted" onClick={() => goTo(page - 1)}>
                  Previous
                </Button>
              )}
              <span aria-current="page" className="inline-flex h-9 min-w-11 items-center justify-center rounded-input bg-mint text-[13px] font-bold text-green">
                {page}
              </span>
              <Button variant="secondary" className="h-9! w-[72px] text-[13px] font-normal text-muted" disabled={page >= lastPage} onClick={() => goTo(page + 1)}>
                Next
              </Button>
            </nav>
          </div>
        </>
      )}
    </div>
  )
}
