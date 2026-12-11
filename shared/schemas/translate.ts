import { z } from 'zod'

export const SUPPORTED_LANGUAGES = [
  { code: 'en', label: 'English', promptName: 'English' },
  { code: 'zh', label: '中文（简体）', promptName: 'Simplified Chinese' },
  { code: 'vi', label: 'Tiếng Việt', promptName: 'Vietnamese' },
  { code: 'ko', label: '한국어', promptName: 'Korean' },
  { code: 'ja', label: '日本語', promptName: 'Japanese' },
] as const

export type SupportedLang = (typeof SUPPORTED_LANGUAGES)[number]['code']

export const SUPPORTED_LANG_CODES = SUPPORTED_LANGUAGES.map(l => l.code) as [
  SupportedLang,
  ...SupportedLang[],
]

export const LANG_PROMPT_NAME_MAP = Object.fromEntries(
  SUPPORTED_LANGUAGES.map(l => [l.code, l.promptName]),
) as Record<SupportedLang, string>

export const MAX_TRANSLATE_TEXT_LENGTH = 2000

export const translateRequestSchema = z.object(
  {
    text: z
      .string({ error: '翻訳する文章を入力してください' })
      .transform(v => v.replace(/\r\n/g, '\n').trim())
      .pipe(
        z
          .string()
          .min(1, '翻訳する文章を入力してください')
          .max(
            MAX_TRANSLATE_TEXT_LENGTH,
            `翻訳する文章は${MAX_TRANSLATE_TEXT_LENGTH}文字以内で入力してください`,
          ),
      ),
    lang: z.enum(SUPPORTED_LANG_CODES, {
      error: '対応していない言語が指定されました',
    }),
  },
  { error: 'リクエスト形式が正しくありません' },
)

export const translateResponseSchema = z.object({
  translation: z.string(),
  cached: z.boolean(),
})

export type TranslateRequest = z.infer<typeof translateRequestSchema>
export type TranslateResponse = z.infer<typeof translateResponseSchema>
