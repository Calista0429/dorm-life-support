import type { FieldErrors, UseFormRegister } from 'react-hook-form'
import { Field } from '../../components/ui/Field'
import { Input } from '../../components/ui/Input'
import type { RegisterValues } from './registerSchema'

export function RegisterFields({
  register,
  errors,
}: {
  register: UseFormRegister<RegisterValues>
  errors: FieldErrors<RegisterValues>
}) {
  return (
    <div className="mt-6 flex flex-col gap-[18px]">
      <Field label="Name" error={errors.name?.message}>
        {(f) => <Input {...f} autoComplete="name" placeholder="Your name" {...register('name')} />}
      </Field>
      <Field label="Phone or student ID" error={errors.account?.message}>
        {(f) => <Input {...f} autoComplete="username" placeholder="Phone number or student ID" {...register('account')} />}
      </Field>
      <Field label="Password" error={errors.password?.message}>
        {(f) => <Input {...f} type="password" autoComplete="new-password" placeholder="8 to 64 characters" {...register('password')} />}
      </Field>
      <Field label="Confirm password" error={errors.confirm?.message}>
        {(f) => <Input {...f} type="password" autoComplete="new-password" placeholder="Enter password again" {...register('confirm')} />}
      </Field>
    </div>
  )
}
