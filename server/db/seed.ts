import { asc } from 'drizzle-orm'
import type { CreateEventInput } from '#shared/schemas/event'
import type { UserRole } from '#shared/schemas/user'
import { type AppDatabase, enableForeignKeys } from './index'
import { events, type UserRow, users } from './schema'

export interface SeedUser {
  readonly id: number
  readonly name: string
  readonly role: UserRole
}

export const SEED_USERS: readonly SeedUser[] = [
  { id: 1, name: '佐藤先生', role: 'teacher' },
  { id: 2, name: 'Linh', role: 'student' },
  { id: 3, name: '田中', role: 'student' },
] as const

export async function seedDatabase(db: AppDatabase): Promise<UserRow[]> {
  await enableForeignKeys(db)

  const now = new Date().toISOString()
  await db
    .insert(users)
    .values(
      SEED_USERS.map(user => ({
        id: user.id,
        name: user.name,
        role: user.role,
        createdAt: now,
      })),
    )
    .onConflictDoNothing({ target: users.id })

  return await db.select().from(users).orderBy(asc(users.id))
}

/**
 * 行事のサンプル（画面確認・受け入れテスト・デモ用の仮データ）。
 * 作成画面と同じ入力形式（createEventRequestSchema を通る値）で持つ。
 * デモの筋書き（Issue #14）が決まったら差し替えてよい。
 */
export const SEED_EVENTS: readonly CreateEventInput[] = [
  {
    title: '就職ガイダンス',
    eventDate: '2027-01-27',
    startTime: '13:30',
    endTime: '15:00',
    location: '大講義室',
    description: '履歴書の書き方と面接の基本を学びます。\n筆記用具と学生証を持参してください。\n服装は自由です。',
  },
  {
    title: '成果発表会',
    eventDate: '2027-02-03',
    startTime: '10:00',
    endTime: '12:00',
    location: '第1ホール',
    description: null,
  },
  {
    title: '学内ハッカソン',
    eventDate: '2027-02-17',
    startTime: '09:30',
    endTime: null,
    location: null,
    description: 'ノートパソコンと充電器を持ってきてください。',
  },
  {
    title: '卒業制作の提出締切',
    eventDate: '2027-02-26',
    startTime: null,
    endTime: null,
    location: '教務室',
    description: null,
  },
  {
    title: '卒業式',
    eventDate: '2027-03-12',
    startTime: null,
    endTime: null,
    location: null,
    description: null,
  },
] as const

export interface SeedEventsResult {
  readonly inserted: number
  readonly total: number
}

/**
 * 行事のサンプルを入れる。events が 0 件のときだけ入れる
 * （行事には一意になる列が無いため、既にある行事は消さず・増やさない）。
 * 作成者は SEED_USERS の先生（行事を作れるのは先生のみ）。
 * seedDatabase の後（先生が users にある状態）で呼ぶこと。
 */
export async function seedEvents(db: AppDatabase): Promise<SeedEventsResult> {
  await enableForeignKeys(db)

  const existing = await db.select({ id: events.id }).from(events).limit(1)
  if (existing.length > 0) {
    return { inserted: 0, total: (await db.select({ id: events.id }).from(events)).length }
  }

  const teacher = SEED_USERS.find(user => user.role === 'teacher')
  if (!teacher) {
    throw new Error('SEED_USERS に teacher がいません')
  }

  const now = new Date().toISOString()
  await db.insert(events).values(
    SEED_EVENTS.map(event => ({
      authorId: teacher.id,
      title: event.title,
      eventDate: event.eventDate,
      startTime: event.startTime ?? null,
      endTime: event.endTime ?? null,
      location: event.location ?? null,
      description: event.description ?? null,
      createdAt: now,
    })),
  )
  return { inserted: SEED_EVENTS.length, total: SEED_EVENTS.length }
}
