import { z } from 'zod'
import { MAX_TRANSLATE_TEXT_LENGTH } from './translate'
import { userIdSchema, userRoleSchema } from './user'

export const MAX_EVENT_TITLE_LENGTH = 100
export const MAX_EVENT_LOCATION_LENGTH = 100
export const MAX_EVENT_DESCRIPTION_LENGTH = MAX_TRANSLATE_TEXT_LENGTH

const EVENT_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/
const EVENT_TIME_REGEX = /^(?:[01]\d|2[0-3]):[0-5]\d$/

function isValidCalendarDate(value: string): boolean {
  if (!EVENT_DATE_REGEX.test(value)) {
    return false
  }
  const [yearStr, monthStr, dayStr] = value.split('-')
  const year = Number(yearStr)
  const month = Number(monthStr)
  const day = Number(dayStr)
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false
  }
  const date = new Date(0)
  date.setUTCFullYear(year, month - 1, day)
  return (
    date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day
  )
}

export const eventIdSchema = z
  .number({ error: '行事IDは正の整数で指定してください' })
  .int({ error: '行事IDは正の整数で指定してください' })
  .positive({ error: '行事IDは正の整数で指定してください' })

export const eventDateSchema = z
  .string({ error: '開催日は YYYY-MM-DD 形式で入力してください' })
  .refine(
    isValidCalendarDate,
    '開催日は実在する日付を YYYY-MM-DD 形式で入力してください',
  )

export const eventTimeSchema = z
  .string({ error: '時刻は 00:00〜23:59 の HH:MM 形式で入力してください' })
  .regex(EVENT_TIME_REGEX, '時刻は 00:00〜23:59 の HH:MM 形式で入力してください')

function createOptionalTimeSchema(label: string) {
  const invalidMessage = `${label}は 00:00〜23:59 の HH:MM 形式で入力してください`
  return z
    .string({ error: invalidMessage })
    .nullable()
    .optional()
    .transform((value) => {
      if (value === null || value === undefined) {
        return null
      }
      return value.trim() === '' ? null : value
    })
    .pipe(
      z
        .string()
        .regex(EVENT_TIME_REGEX, invalidMessage)
        .nullable(),
    )
}

function createOptionalTextSchema(options: {
  label: string
  maxLength: number
  normalizeLineBreaks?: boolean
}) {
  const { label, maxLength, normalizeLineBreaks = false } = options
  return z
    .string({ error: `${label}は文字列で入力してください` })
    .nullable()
    .optional()
    .transform((value) => {
      if (value === null || value === undefined) {
        return null
      }
      const normalized = normalizeLineBreaks
        ? value.replace(/\r\n/g, '\n').trim()
        : value.trim()
      return normalized === '' ? null : normalized
    })
    .pipe(
      z
        .string()
        .min(1)
        .max(maxLength, `${label}は${maxLength}文字以内で入力してください`)
        .nullable(),
    )
}

export const createEventRequestSchema = z
  .object(
    {
      title: z
        .string({ error: '行事タイトルを入力してください' })
        .trim()
        .min(1, '行事タイトルを入力してください')
        .max(
          MAX_EVENT_TITLE_LENGTH,
          `行事タイトルは${MAX_EVENT_TITLE_LENGTH}文字以内で入力してください`,
        ),
      eventDate: eventDateSchema,
      startTime: createOptionalTimeSchema('開始時刻'),
      endTime: createOptionalTimeSchema('終了時刻'),
      location: createOptionalTextSchema({
        label: '開催場所',
        maxLength: MAX_EVENT_LOCATION_LENGTH,
      }),
      description: createOptionalTextSchema({
        label: '持ち物・詳しい内容',
        maxLength: MAX_EVENT_DESCRIPTION_LENGTH,
        normalizeLineBreaks: true,
      }),
    },
    { error: 'リクエスト形式が正しくありません' },
  )
  .superRefine((data, ctx) => {
    // 画面の想定は「なし・開始のみ・開始と終了」の 3 通りなので、終了時刻だけの指定は弾く
    if (data.startTime === null && data.endTime !== null) {
      ctx.addIssue({
        code: 'custom',
        path: ['endTime'],
        message: '終了時刻だけを指定することはできません。開始時刻も入力してください',
      })
    }
    if (
      data.startTime !== null
      && data.endTime !== null
      && data.startTime > data.endTime
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['endTime'],
        message: '終了時刻は開始時刻以降を指定してください',
      })
    }
  })

export type CreateEventInput = z.input<typeof createEventRequestSchema>
export type CreateEventRequest = z.infer<typeof createEventRequestSchema>

export const eventItemSchema = z.object(
  {
    id: eventIdSchema,
    authorId: userIdSchema,
    authorName: z.string().min(1),
    authorRole: userRoleSchema,
    title: z.string().min(1).max(MAX_EVENT_TITLE_LENGTH),
    eventDate: eventDateSchema,
    startTime: eventTimeSchema.nullable(),
    endTime: eventTimeSchema.nullable(),
    location: z.string().min(1).max(MAX_EVENT_LOCATION_LENGTH).nullable(),
    description: z.string().min(1).max(MAX_EVENT_DESCRIPTION_LENGTH).nullable(),
    createdAt: z.string().min(1),
  },
  { error: '行事情報の形式が正しくありません' },
)

export type EventItem = z.infer<typeof eventItemSchema>

export const eventListResponseSchema = z.object({
  items: z.array(eventItemSchema),
})

export type EventListResponse = z.infer<typeof eventListResponseSchema>

export const deleteEventResponseSchema = z.object({
  deletedId: eventIdSchema,
})

export type DeleteEventResponse = z.infer<typeof deleteEventResponseSchema>
