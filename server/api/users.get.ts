import { defineEventHandler } from 'h3'
import type { UserListResponse } from '#shared/schemas/user'
import { listUsers } from '../services/userService'

export default defineEventHandler(async (): Promise<UserListResponse> => {
  return await listUsers()
})
