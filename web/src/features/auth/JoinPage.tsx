import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import homeIcon from '../../assets/icons/home.svg'
import { ApiError, apiFetch } from '../../api/client'
import { INVITE_CODE_PATTERN, useInvite } from '../../api/hooks/useInvite'
import type { JoinResultVO } from '../../api/types'
import { AuthError, AuthLoading } from '../../auth/AuthStatus'
import { useAuth } from '../../auth/authContext'
import { Brand } from '../../components/ui/Brand'
import { Button } from '../../components/ui/Button'
import { Field } from '../../components/ui/Field'
import { Input } from '../../components/ui/Input'
import { MaskIcon } from '../../components/ui/MaskIcon'
import { safeNext } from '../../lib/safeNext'
import { RegisterFields } from './RegisterFields'
import { registerSchema, type RegisterValues } from './registerSchema'

const normalize = (raw: string) => raw.trim().toUpperCase()

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return debounced
}

export function JoinPage() {
  const { me, loading, error: meError, retry, loginWithToken } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [code, setCode] = useState(() => normalize(params.get('code') ?? ''))
  const debouncedCode = useDebounced(code, 300)
  const invite = useInvite(debouncedCode)
  const [formError, setFormError] = useState<string | null>(null)
  const [alreadyMember, setAlreadyMember] = useState(false)

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    // A signed-in user joins without registering, so there is nothing to validate.
    resolver: (values, ctx, opts) => (me ? { values, errors: {} } : zodResolver(registerSchema)(values, ctx, opts)),
    defaultValues: { name: '', account: '', password: '', confirm: '' },
  })

  if (meError) return <AuthError onRetry={retry} />
  if (loading) return <AuthLoading />
  // The invite endpoints answer 403 PASSWORD_CHANGE_REQUIRED until the temporary password is replaced.
  if (me?.mustChangePassword) return <Navigate to="/change-password" replace />

  const preview = debouncedCode === code ? invite.data : undefined
  const inviteError = debouncedCode === code && invite.error instanceof ApiError ? invite.error : null
  let codeError: string | undefined
  if (code.length >= 6 && !INVITE_CODE_PATTERN.test(code)) codeError = 'Invite codes are 6 letters or digits.'
  else if (inviteError?.errorCode === 'INVITE_INVALID') codeError = 'This invite code is invalid or has expired.'
  else if (inviteError) codeError = inviteError.message

  const onSubmit = handleSubmit(async (values) => {
    if (!preview) return
    setFormError(null)
    setAlreadyMember(false)
    try {
      const res = await apiFetch<JoinResultVO>(`/api/invites/${code}/join`, {
        method: 'POST',
        body: me ? undefined : { name: values.name, account: values.account, password: values.password },
      })
      await loginWithToken(res.token)
      navigate(safeNext(params.get('next')) ?? `/rooms/${res.roomId}`, { replace: true })
    } catch (e) {
      if (!(e instanceof ApiError)) throw e
      switch (e.errorCode) {
        case 'ACCOUNT_TAKEN':
          setError('account', { type: 'server', message: 'This account is already registered.' })
          break
        case 'ALREADY_MEMBER':
          setAlreadyMember(true)
          break
        case 'INVITE_INVALID':
          setFormError('This invite code is invalid or has expired.')
          break
        case 'NETWORK':
          setFormError('Network error. Nothing was saved.')
          break
        default:
          setFormError(e.message)
      }
    }
  })

  return (
    <div className="min-h-screen bg-bg px-12 pt-8 pb-16">
      <Brand tone="light" />
      <main className="mx-auto mt-[101px] w-[600px] max-w-full">
        <form
          noValidate
          onSubmit={onSubmit}
          className="flex min-h-[620px] flex-col rounded-panel border border-line bg-paper px-[46px] pt-[38px] pb-[68px]"
        >
          <h1 className="text-[30px] leading-[45px] font-bold text-ink">Join your room</h1>
          <p className="mt-[7px] text-sm text-muted">Enter a roommate&apos;s invite code and check the room details.</p>

          <div className="mt-[37px]">
            <Field label="Invite code" error={codeError}>
              {(f) => (
                <Input
                  {...f}
                  value={code}
                  onChange={(e) => {
                    setCode(normalize(e.target.value))
                    setAlreadyMember(false)
                  }}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  placeholder="6-character code"
                  className="text-ink"
                />
              )}
            </Field>
          </div>

          {preview && (
            <div className="mt-[30px] flex h-[130px] gap-[18px] rounded-[12px] bg-mint pt-[23px] pr-0.5 pl-6">
              <MaskIcon src={homeIcon} size={28} className="mt-[3px] text-green" />
              <div className="min-w-0">
                <p className="text-[21px] leading-8 font-bold text-green">
                  {`${preview.apartment} · ${preview.building}, Room ${preview.roomNo}`}
                </p>
                <p className="mt-2 text-sm whitespace-pre-wrap text-green">
                  {`Admin: ${preview.adminName}   ·   ${preview.memberCount} current members`}
                </p>
              </div>
            </div>
          )}

          {!me && <RegisterFields register={register} errors={errors} />}

          <div className="mt-[31px] text-sm text-muted">
            <p>Join to view this room&apos;s shared expenses and repairs.</p>
            <p>Past expenses are only due if you were assigned a share.</p>
          </div>

          {formError && (
            <p role="alert" className="mt-4 text-xs text-red">
              {formError}
            </p>
          )}
          {alreadyMember && preview && (
            <p role="status" className="mt-4 rounded-input bg-mint px-3.5 py-2.5 text-sm text-green">
              You&apos;re already in this room.{' '}
              <Link to={`/rooms/${preview.roomId}`} className="font-bold underline">
                Open Room {preview.roomNo}
              </Link>
            </p>
          )}

          <Button type="submit" loading={isSubmitting} disabled={!preview} className="mt-[53px] w-full">
            {preview ? `Join Room ${preview.roomNo}` : 'Join room'}
          </Button>
        </form>
        <Link to="/login" className="mt-10 ml-[232px] inline-block text-sm leading-[21px] font-medium text-green">
          Back to sign in
        </Link>
      </main>
    </div>
  )
}
