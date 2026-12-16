import { createError } from 'h3'
import type { User, UserListResponse } from '#shared/schemas/user'
import { type UserRepository, userRepository } from '../repositories/userRepository'

export interface UserServiceDeps {
  repository?: UserRepository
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

export async function listUsers(deps?: UserServiceDeps): Promise<UserListResponse> {
  const repository = deps?.repository ?? userRepository
  try {
    const items = await repository.findAll()
    return { items }
  }
  catch (err) {
    console.error('[userService] Failed to list users:', err)
    throw createInternalServerError()
  }
}

export async function findUserById(
  userId: number,
  deps?: UserServiceDeps,
): Promise<User | null> {
  const repository = deps?.repository ?? userRepository
  try {
    return await repository.findById(userId)
  }
  catch (err) {
    console.error('[userService] Failed to find user by id:', err)
    throw createInternalServerError()
  }
}

export async function getUserByIdOrThrow(
  userId: number,
  deps?: UserServiceDeps,
): Promise<User> {
  const user = await findUserById(userId, deps)
  if (!user) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Not Found',
      message: '指定されたユーザーが見つかりませんでした',
      data: {
        code: 'USER_NOT_FOUND',
      },
    })
  }
  return user
}
