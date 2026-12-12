import * as RadixToast from '@radix-ui/react-toast'
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { cx } from './cx'

type ToastTone = 'success' | 'error'
type ToastItem = { id: number; title: string; description?: string; tone: ToastTone }
type ToastFn = (toast: { title: string; description?: string; tone?: ToastTone }) => void

const ToastContext = createContext<ToastFn | null>(null)

export function useToast(): ToastFn {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>')
  return ctx
}

let nextId = 1

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const toast = useCallback<ToastFn>(({ title, description, tone = 'success' }) => {
    setItems((prev) => [...prev, { id: nextId++, title, description, tone }])
  }, [])
  const value = useMemo(() => toast, [toast])

  return (
    <ToastContext.Provider value={value}>
      <RadixToast.Provider swipeDirection="right" duration={5000}>
        {children}
        {items.map((t) => (
          <RadixToast.Root
            key={t.id}
            onOpenChange={(open) => !open && setItems((prev) => prev.filter((i) => i.id !== t.id))}
            className={cx(
              'rounded-input border bg-paper p-4 shadow-lg',
              t.tone === 'error' ? 'border-red' : 'border-line',
            )}
          >
            <RadixToast.Title className={cx('text-sm font-bold', t.tone === 'error' ? 'text-red' : 'text-ink')}>
              {t.title}
            </RadixToast.Title>
            {t.description ? (
              <RadixToast.Description className="mt-0.5 text-xs text-muted">{t.description}</RadixToast.Description>
            ) : null}
          </RadixToast.Root>
        ))}
        <RadixToast.Viewport className="fixed right-6 bottom-6 z-50 flex w-[360px] max-w-[calc(100vw-32px)] flex-col gap-3 outline-none" />
      </RadixToast.Provider>
    </ToastContext.Provider>
  )
}
