import { defineEventHandler } from 'h3'
import type { SessionResponse } from '#shared/schemas/session'
import { getCurrentUser } from '../utils/auth'

export default defineEventHandler(async (event): Promise<SessionResponse> => {
  const user = await getCurrentUser(event)
  return { user }
})
