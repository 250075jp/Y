import { createError } from 'h3'
import type { User } from '#shared/schemas/user'

type RoleHolder = Pick<User, 'role'>
type IdentityHolder = Pick<User, 'id' | 'role'>

function createForbiddenError(message: string) {
  return createError({
    statusCode: 403,
    statusMessage: 'Forbidden',
    message,
    data: {
      code: 'FORBIDDEN',
    },
  })
}

export function isTeacher(user: RoleHolder): boolean {
  return user.role === 'teacher'
}

export function assertTeacher(
  user: RoleHolder,
  message = 'この操作を行う権限がありません',
): void {
  if (!isTeacher(user)) {
    throw createForbiddenError(message)
  }
}

/**
 * 重要なお知らせの作成権限：先生のみ
 */
export function canCreateImportantPost(user: RoleHolder): boolean {
  return isTeacher(user)
}

export function assertCanCreateImportantPost(user: RoleHolder): void {
  if (!canCreateImportantPost(user)) {
    throw createForbiddenError('重要なお知らせは先生のみ作成できます')
  }
}

/**
 * 投稿の削除権限：投稿した本人または先生
 */
export function canDeletePost(user: IdentityHolder, postAuthorId: number): boolean {
  return isTeacher(user) || user.id === postAuthorId
}

export function assertCanDeletePost(user: IdentityHolder, postAuthorId: number): void {
  if (!canDeletePost(user, postAuthorId)) {
    throw createForbiddenError('この投稿を削除する権限がありません')
  }
}

/**
 * 行事の作成権限：先生のみ
 */
export function canCreateEvent(user: RoleHolder): boolean {
  return isTeacher(user)
}

export function assertCanCreateEvent(user: RoleHolder): void {
  if (!canCreateEvent(user)) {
    throw createForbiddenError('行事の作成は先生のみ行えます')
  }
}

/**
 * 行事の削除権限：先生のみ
 */
export function canDeleteEvent(user: RoleHolder): boolean {
  return isTeacher(user)
}

export function assertCanDeleteEvent(user: RoleHolder): void {
  if (!canDeleteEvent(user)) {
    throw createForbiddenError('行事の削除は先生のみ行えます')
  }
}
