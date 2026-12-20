import type { z } from 'zod'
import type { userSummarySchema } from '@/infra/zod/schemas/users/user-summary'

/** A user as it is shown to a client, never with the password hash. */
export type UserSummaryDTO = z.infer<typeof userSummarySchema>
