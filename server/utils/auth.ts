import {
  createError,
  deleteCookie,
  getCookie,
  getHeader,
  setCookie,
  type H3Event,
} from 'h3'
import type { User } from '#shared/schemas/user'
import {
  assertCanCreateEvent,
  assertCanCreateImportantPost,
  assertCanDeleteEvent,
  assertCanDeletePost,
  assertTeacher,
  canCreateEvent,
  canCreateImportantPost,
  canDeleteEvent,
  canDeletePost,
  isTeacher,
} from '../services/authorizationService'
import { findUserById, type UserServiceDeps } from '../services/userService'

export const SESSION_COOKIE_NAME = 'demo_user_id'
export const SESSION_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 7

export {
  assertCanCreateEvent,
  assertCanCreateImportantPost,
  assertCanDeleteEvent,
  assertCanDeletePost,
  assertTeacher,
  canCreateEvent,
  canCreateImportantPost,
  canDeleteEvent,
  canDeletePost,
  isTeacher,
}

/**
 * HTTPS 経由のリクエストかどうかを判定する。
 * localhost の HTTP 開発・ビルド実行環境では false を返し、Cookie 送受信を確実にする。
 */
export function isSecureRequest(event: H3Event): boolean {
  const forwardedProto = getHeader(event, 'x-forwarded-proto')
  if (forwardedProto) {
    const firstProto = forwardedProto.split(',')[0]?.trim().toLowerCase()
    if (firstProto === 'https') {
      return true
    }
    if (firstProto === 'http') {
      return false
    }
  }

  const socket = event.node.req.socket as { encrypted?: boolean } | undefined
  return socket?.encrypted === true
}

/**
 * Cookie 文字列から正の安全な整数のユーザー ID を取り出す。
 * 不正値（空文字・0・負数・小数・数値以外の文字・MAX_SAFE_INTEGER 超過など）は null を返す。
 */
export function parseSessionUserId(rawValue: string | undefined): number | null {
  if (typeof rawValue !== 'string' || !/^[1-9]\d*$/.test(rawValue)) {
    return null
  }
  const parsed = Number(rawValue)
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    return null
  }
  return parsed
}

export function getSessionCookieOptions(event: H3Event) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    secure: isSecureRequest(event),
    maxAge: SESSION_COOKIE_MAX_AGE_SECONDS,
  }
}

export function setSessionCookie(event: H3Event, userId: number): void {
  setCookie(event, SESSION_COOKIE_NAME, String(userId), getSessionCookieOptions(event))
}

export function clearSessionCookie(event: H3Event): void {
  deleteCookie(event, SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: isSecureRequest(event),
  })
}

/**
 * Cookie の userId から毎回 DB（users テーブル）を参照し、現在のログイン利用者を返す。
 * Cookie 未設定時は null。不正値または DB に存在しない ID の場合は Cookie をクリアして null を返す。
 */
export async function getCurrentUser(
  event: H3Event,
  deps?: UserServiceDeps,
): Promise<User | null> {
  const rawCookie = getCookie(event, SESSION_COOKIE_NAME)
  if (rawCookie === undefined) {
    return null
  }

  const userId = parseSessionUserId(rawCookie)
  if (userId === null) {
    clearSessionCookie(event)
    return null
  }

  const user = await findUserById(userId, deps)
  if (!user) {
    clearSessionCookie(event)
    return null
  }

  return user
}

/**
 * ログイン必須 API 向けヘルパー。未ログイン時は 401 Unauthorized を送出する。
 */
export async function requireUser(
  event: H3Event,
  deps?: UserServiceDeps,
): Promise<User> {
  const user = await getCurrentUser(event, deps)
  if (!user) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Unauthorized',
      message: 'ログインが必要です',
      data: {
        code: 'UNAUTHORIZED',
      },
    })
  }
  return user
}

/**
 * 先生ロール必須 API 向けヘルパー。未ログイン時は 401、生徒など先生以外は 403 を送出する。
 */
export async function requireTeacher(
  event: H3Event,
  deps?: UserServiceDeps,
): Promise<User> {
  const user = await requireUser(event, deps)
  assertTeacher(user, 'この操作は先生のみ実行できます')
  return user
}
