import { createError } from 'h3'
import type { CreatePostInput, Post, PostListResponse } from '#shared/schemas/post'
import type { User } from '#shared/schemas/user'
import { type PostRepository, postRepository } from '../repositories/postRepository'
import { assertCanCreateImportantPost } from './authorizationService'

export interface PostServiceDeps {
  repository?: PostRepository
}

function createInternalServerError() {
  return createError({
    statusCode: 500,
    statusMessage: 'Internal Server Error',
    message: 'サーバー内部でエラーが発生しました',
    data: {
      code: 'INTERNAL_ERROR',
    },
  })
}

export async function listPosts(deps?: PostServiceDeps): Promise<PostListResponse> {
  const repository = deps?.repository ?? postRepository
  try {
    return { items: await repository.findAll() }
  }
  catch (err) {
    console.error('[postService] Failed to list posts:', err)
    throw createInternalServerError()
  }
}

export async function createPost(
  author: User,
  input: CreatePostInput,
  deps?: PostServiceDeps,
): Promise<Post> {
  if (input.isImportant) {
    assertCanCreateImportantPost(author)
  }

  const repository = deps?.repository ?? postRepository
  try {
    const id = await repository.create({
      authorId: author.id,
      body: input.body,
      isImportant: input.isImportant,
    })
    return (await repository.findById(id))!
  }
  catch (err) {
    console.error('[postService] Failed to create post:', err)
    throw createInternalServerError()
  }
}
