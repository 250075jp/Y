import { createError } from 'h3'
import type { CreatePostInput, DeletePostResponse, Post, PostListResponse } from '#shared/schemas/post'
import type { User } from '#shared/schemas/user'
import { type PostRepository, postRepository } from '../repositories/postRepository'
import { assertCanCreateImportantPost, assertCanDeletePost } from './authorizationService'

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

function createPostNotFoundError() {
  return createError({
    statusCode: 404,
    statusMessage: 'Not Found',
    message: '指定された投稿が見つかりませんでした',
    data: {
      code: 'POST_NOT_FOUND',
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
    const post = await repository.findById(id)
    if (!post) {
      throw new Error(`作成した投稿が見つかりません: ${id}`)
    }
    return post
  }
  catch (err) {
    console.error('[postService] Failed to create post:', err)
    throw createInternalServerError()
  }
}

export async function deletePost(
  actor: User,
  id: number,
  deps?: PostServiceDeps,
): Promise<DeletePostResponse> {
  const repository = deps?.repository ?? postRepository
  let post: Post | null
  try {
    post = await repository.findById(id)
  }
  catch (err) {
    console.error('[postService] Failed to find post:', err)
    throw createInternalServerError()
  }
  if (!post) {
    throw createPostNotFoundError()
  }

  // 本人かどうかは投稿者を読まないと分からないので、取得の後に確認する
  assertCanDeletePost(actor, post.authorId)

  let deleted: boolean
  try {
    deleted = await repository.deleteById(id)
  }
  catch (err) {
    console.error('[postService] Failed to delete post:', err)
    throw createInternalServerError()
  }
  if (!deleted) {
    throw createPostNotFoundError()
  }
  return { deletedId: id }
}
