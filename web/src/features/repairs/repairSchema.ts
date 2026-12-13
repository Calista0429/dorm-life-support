import { z } from 'zod'

/** Mirrors Q1: title 1-40, location 1-40, description 1-500, all trimmed. */
export const repairSchema = z.object({
  title: z.string().trim().min(1, 'Enter a title').max(40, 'Use 40 characters or fewer'),
  location: z.string().trim().min(1, 'Enter a location').max(40, 'Use 40 characters or fewer'),
  description: z.string().trim().min(1, 'Describe the issue').max(500, 'Use 500 characters or fewer'),
})

export type RepairFormValues = z.input<typeof repairSchema>
