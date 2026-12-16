import { createError, getRouterParam, readBody, type H3Event } from 'h3'
import type { z } from 'zod'

const POSITIVE_INT_REGEX = /^[1-9]\d*$/

/**
 * ルートパラメータ（例: /api/events/[id] の id）を厳密に正の安全な整数として検証する。
 * 0・負数・小数・先頭ゼロ・数値以外の文字・MAX_SAFE_INTEGER 超過は 400 Bad Request を送出する。
 */
export function parsePositiveIntParam(
  event: H3Event,
  paramName: string,
  label = 'ID',
): number {
  const raw = getRouterParam(event, paramName)
  const message = `${label}は正の整数で指定してください`

  if (typeof raw !== 'string' || !POSITIVE_INT_REGEX.test(raw)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message,
      data: {
        code: 'VALIDATION_ERROR',
        issues: [
          {
            path: paramName,
            message,
          },
        ],
      },
    })
  }

  const parsed = Number(raw)
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message,
      data: {
        code: 'VALIDATION_ERROR',
        issues: [
          {
            path: paramName,
            message,
          },
        ],
      },
    })
  }

  return parsed
}

/**
 * リクエストボディを Zod スキーマで検証し、型安全な値を返す。
 * 不正 JSON または検証失敗時は 400 Bad Request を送出する。
 */
export async function parseRequestBody<T extends z.ZodType>(
  event: H3Event,
  schema: T,
): Promise<z.infer<T>> {
  let rawBody: unknown
  try {
    rawBody = await readBody(event)
  }
  catch {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'リクエスト形式が正しくありません',
      data: {
        code: 'VALIDATION_ERROR',
        issues: [],
      },
    })
  }

  const parsed = schema.safeParse(rawBody)

  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: firstIssue?.message ?? '入力内容が正しくありません',
      data: {
        code: 'VALIDATION_ERROR',
        issues: parsed.error.issues.map(issue => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
    })
  }

  return parsed.data
}
