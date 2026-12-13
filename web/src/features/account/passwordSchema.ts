import { z } from 'zod'
import { passwordRule } from '../auth/registerSchema'

export const newPasswordShape = { newPassword: passwordRule, confirm: z.string() }

/** Cross-field check shared by both forms. */
export const confirmMatches = (v: { newPassword: string; confirm: string }) => v.newPassword === v.confirm
export const confirmMismatch = { path: ['confirm'], message: 'Passwords do not match' }

export type NewPasswordValues = { newPassword: string; confirm: string }
