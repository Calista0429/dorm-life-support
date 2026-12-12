import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useExpenses, useSummary } from '../../api/hooks/useExpenses'
import { useRoom } from '../../api/hooks/useRoom'
import type { ExpenseListQuery, ExpenseTab } from '../../api/types'
import searchIcon from '../../assets/icons/search.svg'
import { StateCard } from '../../components/states/StateCard'
import { Button, buttonClass } from '../../components/ui/Button'
import { Checkbox } from '../../components/ui/Checkbox'
import { Panel } from '../../components/ui/Panel'
import { Tabs } from '../../components/ui/Tabs'
import { currentMonth } from '../../lib/dates'
import { LedgerStats } from './LedgerStats'
import { LedgerTable } from './LedgerTable'
import { MonthSelect } from './MonthSelect'

const PAGE_SIZE = 10
const SEARCH_DEBOUNCE_MS = 300
const TABS: ExpenseTab[] = ['all', 'toConfirm', 'unsettled']
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/

const emptyLine: Record<ExpenseTab, string> = {
  all: 'Nothing here for this month.',
  toConfirm: 'Nothing to confirm.',
  unsettled: 'Everything is settled.',
}

type Patch = { tab?: ExpenseTab; month?: string; q?: string; includeVoid?: boolean; page?: number }

function Skeleton() {
  return (
    <div role="status" aria-label="Loading expenses" className="animate-pulse">
      <div className="h-[45px] w-[200px] rounded-input bg-gray" />
      <div className="mt-[29px] grid grid-cols-3 gap-6">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-[128px] rounded-panel bg-gray" />
        ))}
      </div>
      <div className="mt-6 h-[548px] rounded-panel bg-gray" />
    </div>
  )
}

/** Expense ledger with tabs, month filter, search and pagination (Figma 16:528). Filters live in the URL. */
export function LedgerPage() {
  const roomId = Number(useParams().roomId)
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { data: room } = useRoom(roomId)

  const tab = TABS.find((t) => t === params.get('tab')) ?? 'all'
  const urlQ = (params.get('q') ?? '').trim()
  const rawPage = Number(params.get('page'))
  const page = Number.isSafeInteger(rawPage) && rawPage >= 1 ? rawPage : 1
  const includeVoid = params.get('includeVoid') === 'true'
  const monthParam = params.get('month')
  const current = room ? currentMonth(room.timezone) : undefined
  const month = monthParam && MONTH_RE.test(monthParam) ? monthParam : current

  const latest = useRef(params)
  useEffect(() => {
    latest.current = params
  })

  /** Writes a state change to the URL (a new history entry), omitting defaults and resetting the page unless given. */
  const update = (patch: Patch) => {
    const next = new URLSearchParams(latest.current)
    const set = (key: string, value: string | undefined, isDefault: boolean) =>
      value === undefined || isDefault ? next.delete(key) : next.set(key, value)
    if (patch.tab !== undefined) set('tab', patch.tab, patch.tab === 'all')
    if (patch.month !== undefined) set('month', patch.month, patch.month === current)
    if (patch.q !== undefined) set('q', patch.q.trim(), patch.q.trim() === '')
    if (patch.includeVoid !== undefined) set('includeVoid', 'true', !patch.includeVoid)
    const nextPage = patch.page ?? 1
    set('page', String(nextPage), nextPage === 1)
    if (next.toString() === latest.current.toString()) return // Radix fires onValueChange more than once per click
    latest.current = next
    setParams(next)
  }

  const [text, setText] = useState(urlQ)
  const [seenUrlQ, setSeenUrlQ] = useState(urlQ)
  if (seenUrlQ !== urlQ) {
    // The URL changed (back/forward, Clear search, or our own debounced write): show it unless the box already says the same.
    setSeenUrlQ(urlQ)
    if (text.trim() !== urlQ) setText(urlQ)
  }
  useEffect(() => {
    if (text.trim() === urlQ) return
    const id = setTimeout(() => update({ q: text }), SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `update` is rebuilt every render; only typing should re-arm the timer
  }, [text])

  const onAll = tab === 'all'
  const query: ExpenseListQuery = {
    tab,
    ...(onAll && month ? { month } : {}),
    ...(urlQ ? { q: urlQ } : {}),
    ...(onAll && includeVoid ? { includeVoid: true } : {}),
    page,
    pageSize: PAGE_SIZE,
  }
  const list = useExpenses(roomId, query, month !== undefined) // wait for the room timezone, so the first request carries the right month
  const summary = useSummary(roomId, month)
  // Room-wide probe (no month): is there any expense at all, voided included? Only then is the empty-room card right.
  const probe = useExpenses(roomId, { tab: 'all', includeVoid: true, pageSize: 1 }, month !== undefined)

  if ((list.isError && !list.data) || (summary.isError && !summary.data))
    return <StateCard preset="loadFailed" onAction={() => void Promise.all([list.refetch(), summary.refetch()])} />
  if (!room || !month || !current) return <Skeleton />

  const newPath = `/rooms/${roomId}/expenses/new`
  const total = list.data?.total ?? 0
  const records = list.data?.records ?? []
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const roomIsEmpty = probe.data?.total === 0

  const header = (
    <header className="relative mb-[29px]">
      <h1 className="text-[30px] leading-[45px] font-bold text-ink">Expenses</h1>
      <p className="mt-1 text-sm leading-[21px] text-muted">Receipts for every expense. A record of every share.</p>
      <Link to={newPath} className={buttonClass('primary', 'absolute top-[7px] right-0 w-32')}>
        Add expense
      </Link>
    </header>
  )
  const empty =
    records.length === 0 && total > 0 ? (
      <Button variant="ghost" onClick={() => update({ page: 1 })} className="h-auto! px-0">
        Go to the first page
      </Button>
    ) : urlQ ? (
      <>
        <p>{`No expenses match “${urlQ}”.`}</p>
        <Button variant="ghost" onClick={() => update({ q: '' })} className="mt-2 h-auto! px-0">
          Clear search
        </Button>
      </>
    ) : list.isPending ? (
      'Loading…'
    ) : (
      emptyLine[tab]
    )

  const from = (page - 1) * PAGE_SIZE + 1
  const count = total <= PAGE_SIZE ? `${total} ${total === 1 ? 'expense' : 'expenses'}` : `Showing ${from}–${Math.min(page * PAGE_SIZE, total)} of ${total}`

  return (
    <div>
      {header}
      {summary.data ? (
        <LedgerStats summary={summary.data} isCurrentMonth={month === current} />
      ) : (
        <div role="status" aria-label="Loading summary" className="h-[128px] animate-pulse rounded-panel bg-gray" />
      )}
      <Panel className="mt-6 flex min-h-[548px] flex-col px-3.5 pt-[26px]">
        <div className="flex items-center px-2">
          <div className="-mt-1 self-start">
            <Tabs
              label="Expense filter"
              value={tab}
              onValueChange={(v) => update({ tab: v as ExpenseTab })}
              items={[
                { value: 'all', label: 'All expenses' },
                { value: 'toConfirm', label: `To confirm · ${summary.data?.outstandingToConfirmCount ?? 0}` },
                { value: 'unsettled', label: 'Unsettled' },
              ]}
            />
          </div>
          <div className="ml-auto flex items-center gap-5">
            <Checkbox checked={onAll && includeVoid} disabled={!onAll} onCheckedChange={(v) => update({ includeVoid: v })}>
              Show voided
            </Checkbox>
            <MonthSelect value={month} current={current} disabled={!onAll} onChange={(m) => update({ month: m })} />
            <div className="relative ml-3 w-[160px]">
              <img src={searchIcon} alt="" width={18} height={18} className="pointer-events-none absolute top-1/2 left-0 -translate-y-1/2" />
              <label htmlFor="ledger-search" className="sr-only">
                Search expenses
              </label>
              <input
                id="ledger-search"
                type="search"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Search expenses"
                className="h-[46px] w-full rounded-input bg-transparent pl-[26px] text-[13px] text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-green"
              />
            </div>
          </div>
        </div>
        {roomIsEmpty ? (
          <div className="mt-[26px] pb-7">
            <StateCard preset="noExpenses" onAction={() => void navigate(newPath)} />
          </div>
        ) : (
          <>
            <div className="mt-[26px]">
              <LedgerTable roomId={roomId} expenses={records} empty={empty} />
            </div>
            <div className="mt-auto flex items-center justify-between px-2 pt-6 pb-7">
              <p className="text-[13px] leading-5 text-muted">{count}</p>
              <nav aria-label="Pagination" className="flex items-center gap-3">
                {page > 1 && (
                  <Button variant="secondary" className="h-9! w-[72px] text-[13px] font-normal text-muted" onClick={() => update({ page: page - 1 })}>
                    Previous
                  </Button>
                )}
                <span aria-current="page" className="inline-flex h-9 min-w-11 items-center justify-center rounded-input bg-mint text-[13px] font-bold text-green">
                  {page}
                </span>
                <Button variant="secondary" className="h-9! w-[72px] text-[13px] font-normal text-muted" disabled={page >= lastPage} onClick={() => update({ page: page + 1 })}>
                  Next
                </Button>
              </nav>
            </div>
          </>
        )}
      </Panel>
    </div>
  )
}
