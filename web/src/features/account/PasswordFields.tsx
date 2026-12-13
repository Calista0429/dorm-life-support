import type { FieldErrors, UseFormRegister } from 'react-hook-form'
import { Field } from '../../components/ui/Field'
import { Input } from '../../components/ui/Input'
import type { NewPasswordValues } from './passwordSchema'

export function PasswordFields({
  register,
  errors,
}: {
  register: UseFormRegister<NewPasswordValues>
  errors: FieldErrors<NewPasswordValues>
}) {
  return (
    <>
      <Field label="New password" hint="8 to 64 characters" error={errors.newPassword?.message}>
        {(f) => <Input {...f} type="password" autoComplete="new-password" {...register('newPassword')} />}
      </Field>
      <Field label="Confirm new password" error={errors.confirm?.message}>
        {(f) => <Input {...f} type="password" autoComplete="new-password" {...register('confirm')} />}
      </Field>
    </>
  )
}
