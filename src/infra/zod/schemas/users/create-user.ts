import { UserRole } from '@users/enums/user-role'
import { z } from 'zod'

export const createUserSchema = z.strictObject({
  name: z.string().min(1).max(255).describe('Full name.'),

  email: z.email().max(255).describe('E-mail, used to sign in.'),

  password: z
    .string()
    .min(8)
    .max(128)
    .describe('Password in plain text. It is hashed before it is stored.'),

  role: z
    .enum(UserRole)
    .default(UserRole.MEMBER)
    .describe('What the user is allowed to do. A member when absent.'),

  birthDate: z.coerce
    .date()
    .nullable()
    .default(null)
    .describe('Day the user was born.'),
})
