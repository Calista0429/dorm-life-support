import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Navigate, useNavigate } from 'react-router'
import { z } from 'zod'
import { ApiError } from '../../api/client'
import { useChangePassword } from '../../api/hooks/useChangePassword'
import { useAuth } from '../../auth/authContext'
import { Brand } from '../../components/ui/Brand'
import { Button } from '../../components/ui/Button'
import { PasswordFields } from './PasswordFields'
import { confirmMatches, confirmMismatch, newPasswordShape, type NewPasswordValues } from './passwordSchema'

const schema = z.object(newPasswordShape).refine(confirmMatches, confirmMismatch)

/** Shown after an admin reset: the only page the server lets this user reach until a new password is saved. */
export function ChangePasswordPage() {
  const { me, loginWithToken } = useAuth()
  const navigate = useNavigate()
  const change = useChangePassword()
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<NewPasswordValues>({ resolver: zodResolver(schema), defaultValues: { newPassword: '', confirm: '' } })

  const onSubmit = handleSubmit(async ({ newPassword }) => {
    setFormError(null)
    try {
      const res = await change.mutateAsync({ newPassword })
      await loginWithToken(res.token)
      navigate('/', { replace: true })
    } catch (e) {
      if (e instanceof ApiError && e.errorCode === 'VALIDATION') setError('newPassword', { message: e.message })
      else setFormError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again')
    }
  })

  // Voluntary changes live on the Account page; this one is only for the forced flow.
  if (me && !me.mustChangePassword) return <Navigate to="/" replace />

  return (
    <div className="min-h-screen bg-bg px-6 pt-[120px]">
      <main className="mx-auto w-[468px] max-w-full">
        <Brand tone="light" />
        <h1 className="mt-10 text-[34px] leading-[51px] font-bold text-ink">Set a new password</h1>
        <p className="mt-[5px] text-[15px] leading-[23px] text-muted">
          Your password was reset by the room admin. Choose a new one to continue.
        </p>
        <form noValidate onSubmit={onSubmit} className="mt-[47px]">
          <div className="flex flex-col gap-[26px]">
            <PasswordFields register={register} errors={errors} />
          </div>
          {formError && (
            <p role="alert" className="mt-3 text-xs text-red">
              {formError}
            </p>
          )}
          <Button type="submit" loading={isSubmitting} className="mt-11 w-full">
            Save and continue
          </Button>
        </form>
      </main>
    </div>
  )
}
