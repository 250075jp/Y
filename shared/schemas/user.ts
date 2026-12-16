import { z } from 'zod'

export const USER_ROLES = ['teacher', 'student'] as const

export const userRoleSchema = z.enum(USER_ROLES, {
  error: 'ユーザーロールが不正です',
})

export type UserRole = z.infer<typeof userRoleSchema>

export const userSchema = z.object(
  {
    id: z
      .number({ error: 'ユーザーIDは正の整数で指定してください' })
      .int({ error: 'ユーザーIDは正の整数で指定してください' })
      .positive({ error: 'ユーザーIDは正の整数で指定してください' }),
    name: z
      .string({ error: '表示名を入力してください' })
      .trim()
      .min(1, '表示名を入力してください'),
    role: userRoleSchema,
    createdAt: z
      .string({ error: '作成日時が不正です' })
      .min(1, '作成日時が不正です'),
  },
  { error: 'ユーザー情報の形式が正しくありません' },
)

export type User = z.infer<typeof userSchema>
