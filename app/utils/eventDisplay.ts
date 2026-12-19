// 行事の表示に使う純粋な関数。Nuxt に依存しないので、tests/ からも import できる。
import type { EventItem } from '#shared/schemas/event'

// 画面に出す項目名。カードと翻訳の枠で同じ名前を使う
export const EVENT_FIELD_LABELS = {
  location: '場所',
  description: '持ち物・詳しい内容',
} as const

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'] as const
const EVENT_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

/**
 * 開催日（YYYY-MM-DD、学校の現地の日付）を「12月11日（金）」の形にする。
 * 時間帯の変換をしないよう、曜日は年月日だけから UTC で計算する（サーバーとブラウザで同じ結果になる）。
 */
export function formatEventDate(eventDate: string): string {
  const match = EVENT_DATE_PATTERN.exec(eventDate)
  if (!match) return eventDate
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()]
  return `${month}月${day}日（${weekday}）`
}

/**
 * 時刻の表示。「時刻なし（空文字）／開始のみ（13:00〜）／開始・終了あり（13:00〜15:00）」の 3 通り。
 */
export function formatEventTimeRange(startTime: string | null, endTime: string | null): string {
  if (!startTime) return ''
  return endTime ? `${startTime}〜${endTime}` : `${startTime}〜`
}

export type EventTranslationField = 'title' | 'location' | 'description'

export interface EventTranslationTarget {
  field: EventTranslationField
  text: string
}

/**
 * 翻訳する項目を、値があるものだけ、表示の順（タイトル・場所・持ち物と詳しい内容）に並べる。
 * 翻訳の API は 1 回に 2000 文字までなので、項目をつなげずに 1 項目ずつ送る
 * （どの項目も、作成のときに 2000 文字以内に制限されている）。
 */
export function buildEventTranslationTargets(
  event: Pick<EventItem, 'title' | 'location' | 'description'>,
): EventTranslationTarget[] {
  const fields: EventTranslationField[] = ['title', 'location', 'description']
  const targets: EventTranslationTarget[] = []
  for (const field of fields) {
    const text = event[field]?.trim()
    if (text) targets.push({ field, text })
  }
  return targets
}
