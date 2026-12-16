import { z } from 'zod'
import { userIdSchema, userSchema } from './user'

export const createSessionRequestSchema = z.object(
  {
    userId: userIdSchema,
  },
  { error: 'リクエスト形式が正しくありません' },
)

export type CreateSessionRequest = z.infer<typeof createSessionRequestSchema>

export const sessionResponseSchema = z.object({
  user: userSchema.nullable(),
})

export type SessionResponse = z.infer<typeof sessionResponseSchema>

export const activeSessionResponseSchema = z.object({
  user: userSchema,
})

export type ActiveSessionResponse = z.infer<typeof activeSessionResponseSchema>
