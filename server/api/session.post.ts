import { defineEventHandler } from 'h3'
import {
  type ActiveSessionResponse,
  createSessionRequestSchema,
} from '#shared/schemas/session'
import { getUserByIdOrThrow } from '../services/userService'
import { setSessionCookie } from '../utils/auth'
import { parseRequestBody } from '../utils/validation'

export default defineEventHandler(async (event): Promise<ActiveSessionResponse> => {
  const input = await parseRequestBody(event, createSessionRequestSchema)
  const user = await getUserByIdOrThrow(input.userId)
  setSessionCookie(event, user.id)
  return { user }
})
