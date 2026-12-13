import type { RepairStatus } from '../../api/types'
import checkIcon from '../../assets/icons/check.svg'
import { MaskIcon } from '../../components/ui/MaskIcon'
import { cx } from '../../components/ui/cx'
import { STATUS_LABEL } from '../../lib/repairLabels'

const STEPS: RepairStatus[] = ['SUBMITTED', 'ACCEPTED', 'IN_PROGRESS', 'REVIEW', 'DONE']

/** Five-step progress strip (Figma 16:1958). Steps up to and including the current one are filled. */
export function RepairStepper({ status }: { status: RepairStatus }) {
  const at = STEPS.indexOf(status)
  return (
    <ol aria-label="Repair progress" className="flex">
      {STEPS.map((s, i) => {
        const reached = i <= at
        return (
          <li key={s} aria-current={i === at ? 'step' : undefined} className="flex flex-1 flex-col items-center last:flex-none last:w-[26px]">
            <div className="flex w-full items-center">
              <span className={cx('flex size-[26px] shrink-0 items-center justify-center rounded-full', reached ? 'bg-green' : 'bg-gray')}>
                {reached && <MaskIcon src={checkIcon} size={16} className="text-white" />}
              </span>
              {i < STEPS.length - 1 && <span aria-hidden className={cx('mx-1.5 h-0.5 flex-1', i < at ? 'bg-green' : 'bg-line')} />}
            </div>
            <span className={cx('mt-3 w-[95px] text-center text-xs leading-[18px] font-medium whitespace-nowrap', reached ? 'text-green' : 'text-muted')}>
              {STATUS_LABEL[s]}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
