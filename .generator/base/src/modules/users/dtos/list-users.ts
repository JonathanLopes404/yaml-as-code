import type { z } from 'zod'
import type { listUsersSchema } from '@/infra/zod/schemas/users/list-users'

/** Which page of users to list. */
export type ListUsersDTO = z.infer<typeof listUsersSchema>
