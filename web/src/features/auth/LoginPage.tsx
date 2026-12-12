import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { z } from 'zod'
import { ApiError } from '../../api/client'
import { useAuth } from '../../auth/authContext'
import { Brand } from '../../components/ui/Brand'
import { Button, buttonClass } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { Field } from '../../components/ui/Field'
import { Input } from '../../components/ui/Input'
import { loadLastRoom, sharedByCopy, type LastRoom } from '../../lib/lastRoom'
import { safeNext } from '../../lib/safeNext'

const schema = z.object({
  account: z.string().trim().min(1, 'Enter your account'),
  password: z.string().min(1, 'Enter your password'),
})
type LoginValues = z.infer<typeof schema>

function Hero({ lastRoom }: { lastRoom: LastRoom | null }) {
  return (
    <aside className="hidden w-[640px] shrink-0 flex-col bg-nav px-16 pt-[55px] lg:flex">
      <Brand tone="dark" />
      <h2 className="mt-[112px] text-[46px] leading-[69px] font-bold text-white">
        One room.
        <br />
        Better living, together.
      </h2>
      <p className="mt-9 ml-1 text-lg leading-[27px] text-nav-muted">
        Keep track of shared costs and repairs.
        <br />
        Less admin. More time for life.
      </p>
      {lastRoom && (
        <div className="mt-[116px] ml-1 flex h-[280px] w-[502px] flex-col rounded-[24px] bg-nav-card pt-[27px] pl-8">
          <p className="text-base leading-6 text-nav-muted">{lastRoom.apartment}</p>
          <p className="-ml-0.5 mt-[15px] text-[94px] leading-[141px] font-bold text-white">{lastRoom.roomNo}</p>
          <div className="mt-[3px] flex items-center">
            <div className="flex gap-4">
              {lastRoom.initials.map((initial, i) => (
                <span
                  key={i}
                  className={`flex size-[42px] items-center justify-center rounded-full text-sm font-bold text-green ${i === 3 ? 'bg-plate-avatar-warm' : 'bg-plate-avatar'}`}
                >
                  {initial}
                </span>
              ))}
            </div>
            <p className="ml-[52px] text-sm text-nav-muted">{sharedByCopy(lastRoom.memberCount)}</p>
          </div>
        </div>
      )}
      <p className={`${lastRoom ? 'mt-[87px]' : 'mt-auto pb-[53px]'} ml-px text-[13px] leading-5 text-nav-muted`}>Tongshe · Dorm Life Support</p>
    </aside>
  )
}

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const expired = params.get('expired') === '1'
  const [lastRoom] = useState(loadLastRoom)
  const [formError, setFormError] = useState<string | null>(null)
  const [forgotOpen, setForgotOpen] = useState(false)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(schema), defaultValues: { account: '', password: '' } })

  const onSubmit = handleSubmit(async ({ account, password }) => {
    setFormError(null)
    try {
      await login(account, password)
      navigate(safeNext(params.get('next')) ?? '/', { replace: true })
    } catch (e) {
      if (e instanceof ApiError && e.errorCode === 'LOGIN_FAILED') setFormError('Account or password is incorrect.')
      else setFormError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again')
    }
  })

  return (
    <div className="flex min-h-screen bg-bg">
      <Hero lastRoom={lastRoom} />
      <main className="min-w-0 flex-1 px-6 pt-[194px] lg:px-0">
        <div className="mx-auto w-[468px] max-w-full lg:mx-0 lg:ml-[148px]">
          <h1 className="text-[34px] leading-[51px] font-bold text-ink">Welcome back to Tongshe</h1>
          <p className="mt-[5px] text-[15px] leading-[23px] text-muted">Sign in to your shared living space.</p>
          {expired && (
            <p role="status" className="mt-4 rounded-input bg-sand px-3.5 py-2 text-sm text-amber">
              Session expired. Sign in again to continue.
            </p>
          )}

          <form noValidate onSubmit={onSubmit} className={expired ? 'mt-4' : 'mt-[47px]'}>
            <div className="flex flex-col gap-[26px]">
              <Field label="Account" error={errors.account?.message}>
                {(f) => (
                  <Input
                    {...f}
                    autoComplete="username"
                    placeholder="Phone number or student ID"
                    {...register('account')}
                  />
                )}
              </Field>
              <Field label="Password" error={errors.password?.message}>
                {(f) => <Input {...f} type="password" autoComplete="current-password" placeholder="Enter password" {...register('password')} />}
              </Field>
            </div>
            <div className="-mr-3 mt-[9px] flex justify-end">
              <button
                type="button"
                onClick={() => setForgotOpen(true)}
                className="cursor-pointer text-sm leading-[21px] font-medium text-green focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green"
              >
                Forgot password?
              </button>
            </div>
            {formError && (
              <p role="alert" className="mt-3 text-xs text-red">
                {formError}
              </p>
            )}
            <Button type="submit" loading={isSubmitting} className="mt-11 w-full">
              Sign in to your room
            </Button>
          </form>
          <p className="mt-[19px] text-center text-[13px] leading-5 text-muted">Your room membership will be verified.</p>

          <div className="mt-[41px] h-px bg-line" />
          <p className="mt-[34px] text-sm leading-[21px] text-muted">New here?</p>
          <Link to="/join" className={buttonClass('secondary', 'mt-[18px] w-full')}>
            Join with an invite code
          </Link>
        </div>
      </main>

      <Dialog
        open={forgotOpen}
        onOpenChange={setForgotOpen}
        title="Forgot password?"
        description="Ask your room admin to reset your password."
        footer={
          <Button variant="secondary" onClick={() => setForgotOpen(false)}>
            Got it
          </Button>
        }
      />
    </div>
  )
}
