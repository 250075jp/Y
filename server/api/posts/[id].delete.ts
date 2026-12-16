import { defineEventHandler } from 'h3'
import type { DeletePostResponse } from '#shared/schemas/post'
import { deletePost } from '../../services/postService'
import { requireUser } from '../../utils/auth'
import { parsePositiveIntParam } from '../../utils/validation'

export default defineEventHandler(async (event): Promise<DeletePostResponse> => {
  const user = await requireUser(event)
  const id = parsePositiveIntParam(event, 'id', '投稿ID')
  return await deletePost(user, id)
})
