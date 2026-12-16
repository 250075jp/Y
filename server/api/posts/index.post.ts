import { defineEventHandler } from 'h3'
import { createPostRequestSchema, type Post } from '#shared/schemas/post'
import { createPost } from '../../services/postService'
import { requireUser } from '../../utils/auth'
import { parseRequestBody } from '../../utils/validation'

export default defineEventHandler(async (event): Promise<Post> => {
  const user = await requireUser(event)
  const input = await parseRequestBody(event, createPostRequestSchema)
  return await createPost(user, input)
})
