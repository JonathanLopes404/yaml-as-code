import type { z } from 'zod'
import type { createUserSchema } from '@/infra/zod/schemas/users/create-user'

/** The data needed to create a user. */
export type CreateUserDTO = z.infer<typeof createUserSchema>
