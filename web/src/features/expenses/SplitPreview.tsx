import type { SplitMethod } from '../../api/types'
import infoIcon from '../../assets/icons/state-info.svg'
import { Button } from '../../components/ui/Button'
import { Checkbox } from '../../components/ui/Checkbox'
import { cx } from '../../components/ui/cx'
import { MaskIcon } from '../../components/ui/MaskIcon'
import { Panel } from '../../components/ui/Panel'
import { controlClass } from '../../components/ui/Input'
import { formatMoney } from '../../lib/money'
import { remainderNote } from '../../lib/split'
import { computeSplit, FIELD_IDS, SHARE_TOO_SMALL_MESSAGE } from './expenseSchema'

export type PreviewMember = { userId: number; name: string; isMe?: boolean; left?: boolean }

export interface SplitPreviewProps {
  members: PreviewMember[]
  selected: number[]
  /** The normalized total, or null while the amount is empty or invalid. */
  amount: string | null
  method: SplitMethod
  /** Raw custom amounts by userId. */
  shares: Record<number, string>
  /** Amounts, split method and members cannot change (the expense has payments). */
  locked: boolean
  onMethodChange: (method: SplitMethod) => void
  onToggle: (userId: number, checked: boolean) => void
  onShareChange: (userId: number, value: string) => void
  onShareBlur: (userId: number) => void
  /** Server-independent participant error from validation (e.g. a non-active member). */
  participantsError?: string
  submitLabel: string
  submitting: boolean
  /** Extra reasons to hold submit (upload in flight, nothing to save, ...). */
  submitDisabled: boolean
}

const displayName = (m: PreviewMember) => (m.isMe ? `${m.name} (me)` : m.left ? `${m.name} (left)` : m.name)

function MethodButton({ active, disabled, onClick, children }: { active: boolean; disabled: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        'h-9 flex-1 cursor-pointer rounded-input text-[13px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green disabled:cursor-not-allowed',
        active ? 'bg-mint font-bold text-green' : 'border border-line bg-paper text-muted',
        disabled && 'opacity-60',
      )}
    >
      {children}
    </button>
  )
}

/** Live split preview (Figma 16:789): method toggle, member rows with their shares, total and submit. */
export function SplitPreview(p: SplitPreviewProps) {
  const split = computeSplit(p.amount, p.method, p.selected, p.shares)
  const custom = p.method === 'CUSTOM'
  const remainderName = split.remainderUserId !== null ? p.members.find((m) => m.userId === split.remainderUserId)?.name : undefined
  const problem =
    split.status === 'mismatch' ? split.mismatch : split.status === 'tooSmall' ? SHARE_TOO_SMALL_MESSAGE : null
  const blocked = split.status === 'mismatch' || split.status === 'tooSmall' || split.status === 'noMembers'
  const count = p.selected.length
  const caption =
    split.status === 'noMembers'
      ? 'Select at least one member.'
      : `${count} ${count === 1 ? 'member' : 'members'} selected.${split.status === 'ok' ? ' Shares match the total.' : ''}`

  return (
    <Panel className="h-full min-h-[704px] px-[23px] pt-[21px] pb-[30px]">
      <h2 className="text-[19px] leading-[29px] font-bold text-ink">A fair share, clearly shown</h2>
      <div className="mt-[25px] flex gap-3">
        <MethodButton active={!custom} disabled={p.locked} onClick={() => p.onMethodChange('EQUAL')}>
          Split equally
        </MethodButton>
        <MethodButton active={custom} disabled={p.locked} onClick={() => p.onMethodChange('CUSTOM')}>
          Custom amounts
        </MethodButton>
      </div>

      <p className="mt-7 text-[13px] leading-5 font-medium text-muted" id={FIELD_IDS.participants + '-label'}>
        Members sharing this expense
      </p>
      <ul
        className="mt-[11px]"
        aria-labelledby={FIELD_IDS.participants + '-label'}
        aria-describedby={p.participantsError ? FIELD_IDS.participants + '-error' : undefined}
      >
        {p.members.map((m, i) => {
          const checked = p.selected.includes(m.userId)
          const share = split.shares[m.userId]
          return (
            <li key={m.userId} className="flex h-[70px] items-center gap-0 border-b border-line">
              <div className="min-w-0 flex-1">
                <Checkbox
                  checked={checked}
                  disabled={p.locked || (m.left === true && !checked)}
                  onCheckedChange={(c) => p.onToggle(m.userId, c)}
                  id={i === 0 ? FIELD_IDS.participants : undefined}
                >
                  <span className="flex items-center gap-3">
                    <span
                      aria-hidden
                      className={cx(
                        'inline-flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-green',
                        checked ? 'bg-mint' : 'bg-gray',
                      )}
                    >
                      {m.name.trim().charAt(0).toUpperCase()}
                    </span>
                    <span className="truncate text-sm font-medium">{displayName(m)}</span>
                  </span>
                </Checkbox>
              </div>
              {!checked ? (
                <span className="text-[15px] leading-[23px] font-medium text-muted">Not included</span>
              ) : custom ? (
                <input
                  aria-label={`Share for ${m.name}`}
                  inputMode="decimal"
                  autoComplete="off"
                  value={p.shares[m.userId] ?? ''}
                  disabled={p.locked}
                  onChange={(e) => p.onShareChange(m.userId, e.target.value)}
                  onBlur={() => p.onShareBlur(m.userId)}
                  className={cx(controlClass, 'h-10 w-[124px] border-line text-right text-[15px]')}
                />
              ) : (
                <span className="text-[15px] leading-[23px] font-medium text-ink">{share ? formatMoney(share) : '—'}</span>
              )}
            </li>
          )
        })}
      </ul>
      {p.participantsError && (
        <p id={FIELD_IDS.participants + '-error'} role="alert" className="mt-2 text-xs text-red">
          {p.participantsError}
        </p>
      )}

      {remainderName && (
        <div className="mt-8 flex items-center gap-3 rounded-input bg-mint py-3.5 pr-2 pl-3.5">
          <MaskIcon src={infoIcon} size={18} className="shrink-0 text-green" />
          <p className="text-[13px] leading-5 text-green">{remainderNote(remainderName)}</p>
        </div>
      )}
      {problem && (
        <div role="alert" className="mt-8 flex items-start gap-3 rounded-input bg-rose px-3.5 py-3.5">
          <MaskIcon src={infoIcon} size={18} className="mt-0.5 shrink-0 text-red" />
          <p className="text-[13px] leading-5 text-red">{problem}</p>
        </div>
      )}

      <div className="mt-7 flex items-center justify-between">
        <span className="text-sm leading-[21px] text-muted">Allocated total</span>
        <span className="text-[27px] leading-[41px] font-bold text-ink">{formatMoney(split.allocated ?? '0')}</span>
      </div>
      <p className="mt-2.5 text-xs leading-[18px] text-muted">{caption}</p>

      <Button type="submit" loading={p.submitting} disabled={blocked || p.submitDisabled} className="mt-[30px] w-full">
        {p.submitLabel}
      </Button>
    </Panel>
  )
}
