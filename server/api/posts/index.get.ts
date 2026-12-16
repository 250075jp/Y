import { defineEventHandler } from 'h3'
import type { PostListResponse } from '#shared/schemas/post'
import { listPosts } from '../../services/postService'
import { requireUser } from '../../utils/auth'

export default defineEventHandler(async (event): Promise<PostListResponse> => {
  await requireUser(event)
  return await listPosts()
})
