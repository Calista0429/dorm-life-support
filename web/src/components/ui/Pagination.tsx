import { Button } from './Button'
import { cx } from './cx'

/** Count text plus Previous / current page / Next, shared by every paged list. `unit` is [singular, plural]. */
export function Pagination({
  page,
  total,
  pageSize,
  unit,
  onPage,
  className,
}: {
  page: number
  total: number
  pageSize: number
  unit: [string, string]
  onPage: (page: number) => void
  className?: string
}) {
  const lastPage = Math.max(1, Math.ceil(total / pageSize))
  const from = (page - 1) * pageSize + 1
  const count =
    total <= pageSize ? `${total} ${total === 1 ? unit[0] : unit[1]}` : `Showing ${from}–${Math.min(page * pageSize, total)} of ${total}`
  return (
    <div className={cx('flex items-center justify-between', className)}>
      <p className="text-[13px] leading-5 text-muted">{count}</p>
      <nav aria-label="Pagination" className="flex items-center gap-3">
        {page > 1 && (
          <Button variant="secondary" className="h-9! w-[72px] text-[13px] font-normal text-muted" onClick={() => onPage(page - 1)}>
            Previous
          </Button>
        )}
        <span aria-current="page" className="inline-flex h-9 min-w-11 items-center justify-center rounded-input bg-mint text-[13px] font-bold text-green">
          {page}
        </span>
        <Button variant="secondary" className="h-9! w-[72px] text-[13px] font-normal text-muted" disabled={page >= lastPage} onClick={() => onPage(page + 1)}>
          Next
        </Button>
      </nav>
    </div>
  )
}
