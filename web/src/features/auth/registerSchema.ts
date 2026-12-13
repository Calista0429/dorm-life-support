import { z } from 'zod'

export const passwordRule = z
  .string()
  .min(8, 'Use 8 to 64 characters')
  .max(64, 'Use 8 to 64 characters')
  // BCrypt only takes 72 bytes; a long CJK password can pass 64 characters and still exceed it.
  .refine((v) => new TextEncoder().encode(v).length <= 72, 'Use at most 72 bytes; try a shorter password')

/** Mirrors R15: name 1-20, account 3-32 of [A-Za-z0-9], password 8-64 characters and at most 72 UTF-8 bytes. */
export const registerSchema = z
  .object({
    name: z.string().trim().min(1, 'Enter your name').max(20, 'Use 20 characters or fewer'),
    account: z.string().trim().regex(/^[A-Za-z0-9]{3,32}$/, 'Use 3 to 32 letters or digits'),
    password: passwordRule,
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' })

export type RegisterValues = z.input<typeof registerSchema>
