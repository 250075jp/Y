import { createError, readBody, type H3Event } from 'h3'
import type { z } from 'zod'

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
