import { UserRole } from '@users/enums/user-role'
import { z } from 'zod'

export const userSummarySchema = z.strictObject({
  id: z.int().min(1).describe('Id of the user.'),

  name: z.string().min(1).max(255).describe('Full name.'),

  email: z.email().max(255).describe('E-mail, used to sign in.'),

  role: z.enum(UserRole).describe('What the user is allowed to do.'),
})
