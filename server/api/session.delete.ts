import { defineEventHandler } from 'h3'
import type { SessionResponse } from '#shared/schemas/session'
import { clearSessionCookie } from '../utils/auth'

export default defineEventHandler((event): SessionResponse => {
  clearSessionCookie(event)
  return { user: null }
})
