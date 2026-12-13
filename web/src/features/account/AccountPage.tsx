import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { ApiError } from '../../api/client'
import { useChangePassword } from '../../api/hooks/useChangePassword'
import { useAuth } from '../../auth/authContext'
import { Button } from '../../components/ui/Button'
import { Field } from '../../components/ui/Field'
import { Input } from '../../components/ui/Input'
import { Panel } from '../../components/ui/Panel'
import { useToast } from '../../components/ui/Toast'
import { PasswordFields } from './PasswordFields'
import { confirmMatches, confirmMismatch, newPasswordShape } from './passwordSchema'

const schema = z.object({ currentPassword: z.string().min(1, 'Enter your current password'), ...newPasswordShape }).refine(confirmMatches, confirmMismatch)
type Values = z.infer<typeof schema>

export function AccountPage() {
  const { me, loginWithToken } = useAuth()
  const toast = useToast()
  const change = useChangePassword()
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { currentPassword: '', newPassword: '', confirm: '' } })

  const onSubmit = handleSubmit(async ({ currentPassword, newPassword }) => {
    setFormError(null)
    try {
      const res = await change.mutateAsync({ currentPassword, newPassword })
      await loginWithToken(res.token)
      reset()
      toast({ title: 'Password changed. Other devices were signed out.' })
    } catch (e) {
      if (e instanceof ApiError && e.errorCode === 'VALIDATION') {
        setError(e.message.startsWith('Current password') ? 'currentPassword' : 'newPassword', { message: e.message })
      } else setFormError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again')
    }
  })

  return (
    <div>
      <header className="mb-[29px]">
        <h1 className="text-[30px] leading-[45px] font-bold text-ink">Account</h1>
        <p className="mt-1 text-sm leading-[21px] text-muted">{`${me?.name} · ${me?.account}`}</p>
      </header>
      <Panel className="w-[520px] max-w-full p-6">
        <h2 className="text-base leading-6 font-bold text-ink">Change password</h2>
        <form noValidate onSubmit={onSubmit} className="mt-5">
          <div className="flex flex-col gap-[22px]">
            <Field label="Current password" error={errors.currentPassword?.message}>
              {(f) => <Input {...f} type="password" autoComplete="current-password" {...register('currentPassword')} />}
            </Field>
            <PasswordFields register={register} errors={errors} />
          </div>
          {formError && (
            <p role="alert" className="mt-3 text-xs text-red">
              {formError}
            </p>
          )}
          <Button type="submit" loading={isSubmitting} className="mt-6">
            Change password
          </Button>
        </form>
      </Panel>
    </div>
  )
}
