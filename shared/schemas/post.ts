import { z } from 'zod'
import { MAX_TRANSLATE_TEXT_LENGTH } from './translate'
import { userIdSchema, userRoleSchema } from './user'

// 投稿はそのまま翻訳 API に渡すので、上限をそろえる
export const MAX_POST_BODY_LENGTH = MAX_TRANSLATE_TEXT_LENGTH

export const createPostRequestSchema = z.object(
  {
    body: z
      .string({ error: '本文を入力してください' })
      .transform(v => v.replace(/\r\n/g, '\n').trim())
      .pipe(
        z
          .string()
          .min(1, '本文を入力してください')
          .max(MAX_POST_BODY_LENGTH, `本文は${MAX_POST_BODY_LENGTH}文字以内で入力してください`),
      ),
    isImportant: z.boolean({ error: '重要の指定が正しくありません' }).default(false),
  },
  { error: 'リクエスト形式が正しくありません' },
)

export type CreatePostRequest = z.input<typeof createPostRequestSchema>
export type CreatePostInput = z.output<typeof createPostRequestSchema>

export const postSchema = z.object({
  id: z.number().int().positive(),
  body: z.string(),
  isImportant: z.boolean(),
  createdAt: z.string(),
  authorId: userIdSchema,
  authorName: z.string(),
  authorRole: userRoleSchema,
})

export type Post = z.infer<typeof postSchema>

export const postListResponseSchema = z.object({
  items: z.array(postSchema),
})

export type PostListResponse = z.infer<typeof postListResponseSchema>

export const deletePostResponseSchema = z.object({
  deletedId: z.number().int().positive(),
})

export type DeletePostResponse = z.infer<typeof deletePostResponseSchema>
