import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { eq, sql } from 'drizzle-orm'
import {
  generateSQLiteDrizzleJson,
  generateSQLiteMigration,
} from 'drizzle-kit/api'
import { createEvent as createH3Event, type H3Event } from 'h3'
import {
  createEventRequestSchema,
  deleteEventResponseSchema,
  eventDateSchema,
  eventIdSchema,
  eventItemSchema,
  eventListResponseSchema,
  eventTimeSchema,
  MAX_EVENT_DESCRIPTION_LENGTH,
  MAX_EVENT_LOCATION_LENGTH,
  MAX_EVENT_TITLE_LENGTH,
} from '#shared/schemas/event'
import { MAX_TRANSLATE_TEXT_LENGTH } from '#shared/schemas/translate'
import type { User } from '#shared/schemas/user'
import eventDeleteHandler from '../server/api/events/[id].delete'
import eventGetHandler from '../server/api/events/[id].get'
import eventsGetHandler from '../server/api/events/index.get'
import eventsPostHandler from '../server/api/events/index.post'
import sessionPostHandler from '../server/api/session.post'
import { type AppDatabase, createDb, enableForeignKeys, useDb } from '../server/db'
import * as schema from '../server/db/schema'
import { events } from '../server/db/schema'
import { seedDatabase } from '../server/db/seed'
import {
  createEventRepository,
  type EventRepository,
} from '../server/repositories/eventRepository'
import {
  createEvent,
  deleteEvent,
  getEventById,
  listEvents,
} from '../server/services/eventService'
import { parsePositiveIntParam } from '../server/utils/validation'

let schemaStatementsPromise: Promise<string[]> | null = null

function getSchemaStatements(): Promise<string[]> {
  if (!schemaStatementsPromise) {
    schemaStatementsPromise = (async () => {
      const prev = await generateSQLiteDrizzleJson({})
      const cur = await generateSQLiteDrizzleJson(schema, prev.id)
      return await generateSQLiteMigration(prev, cur)
    })()
  }
  return schemaStatementsPromise
}

async function applySchema(db: AppDatabase): Promise<void> {
  const statements = await getSchemaStatements()
  for (const statement of statements) {
    await db.run(sql.raw(statement))
  }
  await enableForeignKeys(db)
}

async function createTestDb(options?: { seed?: boolean }): Promise<AppDatabase> {
  const db = createDb('file::memory:')
  await applySchema(db)
  if (options?.seed !== false) {
    await seedDatabase(db)
  }
  return db
}

interface MockEventOptions {
  method?: string
  url?: string
  body?: string
  cookie?: string
  params?: Record<string, string>
  headers?: Record<string, string>
}

function createMockEvent(options: MockEventOptions = {}): H3Event {
  const socket = new Socket()
  const req = new IncomingMessage(socket)
  req.method = options.method ?? 'GET'
  req.url = options.url ?? '/api/events'

  const headers: Record<string, string> = { ...(options.headers ?? {}) }
  if (options.cookie !== undefined) {
    headers.cookie = options.cookie
  }
  if (options.body !== undefined) {
    headers['content-type'] ??= 'application/json'
    headers['content-length'] = String(Buffer.byteLength(options.body))
  }
  req.headers = headers

  const res = new ServerResponse(req)
  if (options.body !== undefined) {
    req.push(options.body)
  }
  req.push(null)

  const event = createH3Event(req, res)
  if (options.params) {
    event.context.params = options.params
  }
  return event
}

function getSetCookieHeaders(event: H3Event): string[] {
  const raw = event.node.res.getHeader('set-cookie')
  if (!raw) {
    return []
  }
  if (Array.isArray(raw)) {
    return raw.map(String)
  }
  return [String(raw)]
}

function extractCookiePair(setCookieHeader: string): string {
  return setCookieHeader.split(';')[0] ?? ''
}

function getErrorInfo(err: unknown) {
  assert.ok(err && typeof err === 'object', 'Expected an error object')
  return err as {
    statusCode?: number
    statusMessage?: string
    message?: string
    data?: { code?: string, issues?: Array<{ path: string, message: string }> }
  }
}

describe('shared/schemas/event', () => {
  it('文字数上限定数が規約と一致し、MAX_EVENT_DESCRIPTION_LENGTH は翻訳上限を SSoT 参照している', () => {
    assert.equal(MAX_EVENT_TITLE_LENGTH, 100)
    assert.equal(MAX_EVENT_LOCATION_LENGTH, 100)
    assert.equal(MAX_EVENT_DESCRIPTION_LENGTH, MAX_TRANSLATE_TEXT_LENGTH)
    assert.equal(MAX_EVENT_DESCRIPTION_LENGTH, 2000)
  })

  it('eventIdSchema が正の安全な整数のみを受け入れる', () => {
    assert.equal(eventIdSchema.safeParse(1).success, true)
    assert.equal(eventIdSchema.safeParse(Number.MAX_SAFE_INTEGER).success, true)

    for (const invalid of [0, -1, 1.5, '1', null, undefined, Number.MAX_SAFE_INTEGER + 1]) {
      const parsed = eventIdSchema.safeParse(invalid)
      assert.equal(parsed.success, false, `Expected failure for ${String(invalid)}`)
      assert.equal(parsed.error.issues[0]?.message, '行事IDは正の整数で指定してください')
    }
  })

  it('eventDateSchema が YYYY-MM-DD の実在する日付のみを受け入れ、存在しない日付を拒否する', () => {
    for (const validDate of ['2027-01-20', '2026-12-31', '2028-02-29', '2000-02-29']) {
      const parsed = eventDateSchema.safeParse(validDate)
      assert.equal(parsed.success, true, `Expected valid date: ${validDate}`)
    }

    for (const invalidDate of [
      '2027-02-30',
      '2027-02-29', // 平年の2/29
      '2100-02-29', // 400で割り切れない100の倍数年の2/29
      '2027-04-31',
      '2027-13-01',
      '2027-00-10',
      '2027-01-00',
      '0000-01-01',
      '2027-1-1',
      '2027/01/20',
      ' 2027-01-20',
      '2027-01-20 ',
      '2027-01-20T09:00:00Z',
      '',
      null,
      123,
    ]) {
      const parsed = eventDateSchema.safeParse(invalidDate)
      assert.equal(parsed.success, false, `Expected invalid date: ${String(invalidDate)}`)
    }
  })

  it('eventTimeSchema が 00:00〜23:59 の HH:MM 形式のみを受け入れる', () => {
    for (const validTime of ['00:00', '09:05', '12:30', '23:59']) {
      const parsed = eventTimeSchema.safeParse(validTime)
      assert.equal(parsed.success, true, `Expected valid time: ${validTime}`)
    }

    for (const invalidTime of [
      '24:00',
      '25:00',
      '12:60',
      '9:00',
      '09:5',
      '-01:00',
      '12:00:00',
      ' 10:00 ',
      '',
      null,
      1000,
    ]) {
      const parsed = eventTimeSchema.safeParse(invalidTime)
      assert.equal(parsed.success, false, `Expected invalid time: ${String(invalidTime)}`)
    }
  })

  it('createEventRequestSchema が任意項目の null 正規化・前後トリム・時刻前後検証・文字数境界を正しく検証する', () => {
    // 1. 必須項目のみ（任意項目省略 -> すべて null 正規化）
    const minimal = createEventRequestSchema.safeParse({
      title: '  始業式  ',
      eventDate: '2027-01-12',
    })
    assert.equal(minimal.success, true)
    assert.deepEqual(minimal.data, {
      title: '始業式',
      eventDate: '2027-01-12',
      startTime: null,
      endTime: null,
      location: null,
      description: null,
    })

    // 2. 任意項目が null / undefined / 空白のみ文字列 -> すべて null 正規化
    const blankOptional = createEventRequestSchema.safeParse({
      title: '避難訓練',
      eventDate: '2027-01-15',
      startTime: '   ',
      endTime: '',
      location: '\t \n',
      description: '   \r\n  ',
    })
    assert.equal(blankOptional.success, true)
    assert.deepEqual(blankOptional.data, {
      title: '避難訓練',
      eventDate: '2027-01-15',
      startTime: null,
      endTime: null,
      location: null,
      description: null,
    })

    // 3. 開始時刻 = 終了時刻（同一時刻）は許容、改行コード CRLF は LF に正規化
    const sameTime = createEventRequestSchema.safeParse({
      title: '集合点呼',
      eventDate: '2028-02-29',
      startTime: '10:00',
      endTime: '10:00',
      location: '  体育館  ',
      description: '  持ち物：\r\n上履き  ',
    })
    assert.equal(sameTime.success, true)
    assert.deepEqual(sameTime.data, {
      title: '集合点呼',
      eventDate: '2028-02-29',
      startTime: '10:00',
      endTime: '10:00',
      location: '体育館',
      description: '持ち物：\n上履き',
    })

    // 4. 開始時刻のみは許容、終了時刻だけは拒否（画面の想定は「なし・開始のみ・開始と終了」の 3 通り）
    assert.equal(
      createEventRequestSchema.safeParse({
        title: '朝会',
        eventDate: '2027-01-20',
        startTime: '08:30',
      }).success,
      true,
    )
    const endOnly = createEventRequestSchema.safeParse({
      title: '提出締切',
      eventDate: '2027-01-20',
      endTime: '17:00',
    })
    assert.equal(endOnly.success, false)
    assert.equal(
      endOnly.error.issues[0]?.message,
      '終了時刻だけを指定することはできません。開始時刻も入力してください',
    )
    assert.deepEqual(endOnly.error.issues[0]?.path, ['endTime'])
    // 開始時刻が空白のみ（null 正規化）でも終了時刻だけの扱いになる
    assert.equal(
      createEventRequestSchema.safeParse({
        title: '提出締切',
        eventDate: '2027-01-20',
        startTime: '  ',
        endTime: '17:00',
      }).success,
      false,
    )

    // 5. 開始時刻 > 終了時刻は拒否
    const reversed = createEventRequestSchema.safeParse({
      title: '懇談会',
      eventDate: '2027-01-20',
      startTime: '14:00',
      endTime: '13:59',
    })
    assert.equal(reversed.success, false)
    assert.equal(reversed.error.issues[0]?.message, '終了時刻は開始時刻以降を指定してください')
    assert.deepEqual(reversed.error.issues[0]?.path, ['endTime'])

    // 6. title / location / description の文字数境界値（ちょうど上限 OK / +1 NG）
    const atBoundary = createEventRequestSchema.safeParse({
      title: 'あ'.repeat(MAX_EVENT_TITLE_LENGTH),
      eventDate: '2027-01-20',
      location: 'い'.repeat(MAX_EVENT_LOCATION_LENGTH),
      description: 'う'.repeat(MAX_EVENT_DESCRIPTION_LENGTH),
    })
    assert.equal(atBoundary.success, true)

    assert.equal(
      createEventRequestSchema.safeParse({
        title: '   ',
        eventDate: '2027-01-20',
      }).success,
      false,
    )
    assert.equal(
      createEventRequestSchema.safeParse({
        title: 'あ'.repeat(MAX_EVENT_TITLE_LENGTH + 1),
        eventDate: '2027-01-20',
      }).success,
      false,
    )
    assert.equal(
      createEventRequestSchema.safeParse({
        title: 'テスト',
        eventDate: '2027-01-20',
        location: 'い'.repeat(MAX_EVENT_LOCATION_LENGTH + 1),
      }).success,
      false,
    )
    assert.equal(
      createEventRequestSchema.safeParse({
        title: 'テスト',
        eventDate: '2027-01-20',
        description: 'う'.repeat(MAX_EVENT_DESCRIPTION_LENGTH + 1),
      }).success,
      false,
    )

    // 7. 任意項目に非文字列（数値・配列など）が来た場合はエラーとして弾く
    for (const badPayload of [
      { title: 'テスト', eventDate: '2027-01-20', startTime: 1000 },
      { title: 'テスト', eventDate: '2027-01-20', endTime: true },
      { title: 'テスト', eventDate: '2027-01-20', location: 123 },
      { title: 'テスト', eventDate: '2027-01-20', description: ['a'] },
    ]) {
      assert.equal(createEventRequestSchema.safeParse(badPayload).success, false)
    }

    // 8. 非オブジェクトボディは拒否
    for (const badBody of [null, undefined, 'str', 123, []]) {
      const parsed = createEventRequestSchema.safeParse(badBody)
      assert.equal(parsed.success, false)
      assert.equal(parsed.error.issues[0]?.message, 'リクエスト形式が正しくありません')
    }
  })

  it('eventItemSchema / eventListResponseSchema / deleteEventResponseSchema が期待通り検証する', () => {
    const sampleItem = {
      id: 1,
      authorId: 1,
      authorName: '佐藤先生',
      authorRole: 'teacher' as const,
      title: '卒業制作発表会',
      eventDate: '2027-01-25',
      startTime: '13:00',
      endTime: '16:00',
      location: '講堂',
      description: '筆記用具を持参してください',
      createdAt: '2026-12-14T04:00:00.000Z',
    }
    assert.equal(eventItemSchema.safeParse(sampleItem).success, true)
    assert.equal(eventListResponseSchema.safeParse({ items: [sampleItem] }).success, true)
    assert.equal(deleteEventResponseSchema.safeParse({ deletedId: 1 }).success, true)
    assert.equal(deleteEventResponseSchema.safeParse({ deletedId: 0 }).success, false)
  })
})

describe('server/utils/validation (parsePositiveIntParam)', () => {
  it('正の安全な整数文字列のみを通過させ、不正パラメータを 400 VALIDATION_ERROR で弾く', () => {
    assert.equal(
      parsePositiveIntParam(createMockEvent({ params: { id: '1' } }), 'id', '行事ID'),
      1,
    )
    assert.equal(
      parsePositiveIntParam(
        createMockEvent({ params: { id: String(Number.MAX_SAFE_INTEGER) } }),
        'id',
        '行事ID',
      ),
      Number.MAX_SAFE_INTEGER,
    )

    for (const invalid of [
      undefined,
      '',
      '0',
      '-1',
      '01',
      '1.5',
      ' 1',
      '1 ',
      '+1',
      '1abc',
      'abc',
      '9007199254740992', // MAX_SAFE_INTEGER + 1
    ]) {
      const event = createMockEvent(
        invalid === undefined ? {} : { params: { id: invalid } },
      )
      assert.throws(
        () => parsePositiveIntParam(event, 'id', '行事ID'),
        (err: unknown) => {
          const info = getErrorInfo(err)
          assert.equal(info.statusCode, 400)
          assert.equal(info.statusMessage, 'Bad Request')
          assert.equal(info.message, '行事IDは正の整数で指定してください')
          assert.equal(info.data?.code, 'VALIDATION_ERROR')
          assert.deepEqual(info.data?.issues, [
            { path: 'id', message: '行事IDは正の整数で指定してください' },
          ])
          return true
        },
        `Expected 400 for param=${String(invalid)}`,
      )
    }
  })
})

describe('server/repositories/eventRepository', () => {
  it('INNER JOIN フラット形式・決定的ソート順（eventDate ASC -> startTime ASC(NULL先頭) -> id ASC）・作成/詳細/物理削除を検証する', async () => {
    const db = await createTestDb()
    try {
      const repository = createEventRepository(db)

      // 初期状態は空
      assert.deepEqual(await repository.findAll(), [])
      assert.equal(await repository.findById(1), null)

      // ソート順検証のため、意図的にバラバラの順序で投入する
      const eFeb = await repository.create({
        authorId: 1,
        title: '2月行事',
        eventDate: '2027-02-10',
        startTime: '10:00',
        endTime: '11:00',
        location: '会議室',
        description: null,
      })
      const eJan20Afternoon = await repository.create({
        authorId: 1,
        title: '1/20 午後行事',
        eventDate: '2027-01-20',
        startTime: '14:00',
        endTime: '16:00',
        location: '体育館',
        description: '上履き持参',
      })
      const eJan20Morning1 = await repository.create({
        authorId: 1,
        title: '1/20 同時刻1',
        eventDate: '2027-01-20',
        startTime: '09:00',
        endTime: '10:00',
        location: null,
        description: null,
      })
      const eJan20Morning2 = await repository.create({
        authorId: 1,
        title: '1/20 同時刻2',
        eventDate: '2027-01-20',
        startTime: '09:00',
        endTime: '10:30',
        location: null,
        description: null,
      })
      const eJan20AllDay = await repository.create({
        authorId: 1,
        title: '1/20 終日行事',
        eventDate: '2027-01-20',
        startTime: null,
        endTime: null,
        location: '校内全域',
        description: null,
      })
      const eJan15 = await repository.create({
        authorId: 1,
        title: '1/15 行事',
        eventDate: '2027-01-15',
        startTime: '15:00',
        endTime: null,
        location: null,
        description: null,
      })

      // 作成結果のフラット形式（authorId / authorName / authorRole）検証
      assert.equal(eventItemSchema.safeParse(eJan20Afternoon).success, true)
      assert.equal(eJan20Afternoon.authorId, 1)
      assert.equal(eJan20Afternoon.authorName, '佐藤先生')
      assert.equal(eJan20Afternoon.authorRole, 'teacher')

      // ソート順検証：eventDate ASC -> startTime ASC（NULL先頭） -> id ASC
      const all = await repository.findAll()
      assert.deepEqual(
        all.map(e => ({
          id: e.id,
          title: e.title,
          eventDate: e.eventDate,
          startTime: e.startTime,
        })),
        [
          { id: eJan15.id, title: '1/15 行事', eventDate: '2027-01-15', startTime: '15:00' },
          { id: eJan20AllDay.id, title: '1/20 終日行事', eventDate: '2027-01-20', startTime: null },
          { id: eJan20Morning1.id, title: '1/20 同時刻1', eventDate: '2027-01-20', startTime: '09:00' },
          { id: eJan20Morning2.id, title: '1/20 同時刻2', eventDate: '2027-01-20', startTime: '09:00' },
          { id: eJan20Afternoon.id, title: '1/20 午後行事', eventDate: '2027-01-20', startTime: '14:00' },
          { id: eFeb.id, title: '2月行事', eventDate: '2027-02-10', startTime: '10:00' },
        ],
      )

      // findById
      const found = await repository.findById(eJan20Afternoon.id)
      assert.deepEqual(found, eJan20Afternoon)
      assert.equal(await repository.findById(9999), null)

      // deleteById（物理削除）
      assert.equal(await repository.deleteById(eJan20Afternoon.id), true)
      assert.equal(await repository.deleteById(eJan20Afternoon.id), false)
      assert.equal(await repository.findById(eJan20Afternoon.id), null)

      // DB テーブル上からも行自体が消えていることを直接確認
      const rawRows = await db
        .select()
        .from(events)
        .where(eq(events.id, eJan20Afternoon.id))
      assert.equal(rawRows.length, 0)
    }
    finally {
      db.$client.close()
    }
  })
})

describe('server/services/eventService', () => {
  const teacher: User = {
    id: 1,
    name: '佐藤先生',
    role: 'teacher',
    createdAt: '2026-12-14T00:00:00.000Z',
  }
  const student: User = {
    id: 2,
    name: 'Linh',
    role: 'student',
    createdAt: '2026-12-14T00:00:00.000Z',
  }

  it('先生の作成・取得・一覧・削除、生徒の 403、不存在 ID の 404 を正しく処理する', async () => {
    const db = await createTestDb()
    try {
      const repository = createEventRepository(db)

      // 生徒による作成は 403 FORBIDDEN
      await assert.rejects(
        () =>
          createEvent(
            student,
            {
              title: '生徒の勝手な行事',
              eventDate: '2027-01-20',
              startTime: null,
              endTime: null,
              location: null,
              description: null,
            },
            { repository },
          ),
        (err: unknown) => {
          const info = getErrorInfo(err)
          assert.equal(info.statusCode, 403)
          assert.equal(info.statusMessage, 'Forbidden')
          assert.equal(info.message, '行事の作成は先生のみ行えます')
          assert.equal(info.data?.code, 'FORBIDDEN')
          return true
        },
      )

      // 先生による作成 -> 成功
      const created = await createEvent(
        teacher,
        {
          title: '球技大会',
          eventDate: '2027-01-22',
          startTime: '09:30',
          endTime: '15:00',
          location: 'グラウンド',
          description: '体操服・飲み物',
        },
        { repository },
      )
      assert.equal(created.authorId, teacher.id)
      assert.equal(created.authorName, '佐藤先生')
      assert.equal(created.authorRole, 'teacher')

      // 一覧・詳細取得
      const list = await listEvents({ repository })
      assert.equal(list.items.length, 1)
      assert.deepEqual(list.items[0], created)

      const detail = await getEventById(created.id, { repository })
      assert.deepEqual(detail, created)

      // 不存在 ID の取得は 404 EVENT_NOT_FOUND
      await assert.rejects(
        () => getEventById(9999, { repository }),
        (err: unknown) => {
          const info = getErrorInfo(err)
          assert.equal(info.statusCode, 404)
          assert.equal(info.statusMessage, 'Not Found')
          assert.equal(info.message, '指定された行事が見つかりませんでした')
          assert.equal(info.data?.code, 'EVENT_NOT_FOUND')
          return true
        },
      )

      // 生徒による削除は 403 FORBIDDEN（DB のデータは消されない）
      await assert.rejects(
        () => deleteEvent(student, created.id, { repository }),
        (err: unknown) => {
          const info = getErrorInfo(err)
          assert.equal(info.statusCode, 403)
          assert.equal(info.statusMessage, 'Forbidden')
          assert.equal(info.message, '行事の削除は先生のみ行えます')
          assert.equal(info.data?.code, 'FORBIDDEN')
          return true
        },
      )
      assert.ok(await getEventById(created.id, { repository }))

      // 先生による削除 -> 成功
      const deleted = await deleteEvent(teacher, created.id, { repository })
      assert.deepEqual(deleted, { deletedId: created.id })

      // 削除済み ID への再削除は 404 EVENT_NOT_FOUND
      await assert.rejects(
        () => deleteEvent(teacher, created.id, { repository }),
        (err: unknown) => {
          const info = getErrorInfo(err)
          assert.equal(info.statusCode, 404)
          assert.equal(info.statusMessage, 'Not Found')
          assert.equal(info.data?.code, 'EVENT_NOT_FOUND')
          return true
        },
      )
    }
    finally {
      db.$client.close()
    }
  })

  it('DB 障害発生時は生 SQL を漏洩せず 500 INTERNAL_ERROR を返す', async () => {
    const failingRepo: EventRepository = {
      async findAll() {
        throw new Error('SQLITE_ERROR: SELECT * FROM events failed')
      },
      async findById() {
        throw new Error('SQLITE_BUSY: database is locked')
      },
      async create() {
        throw new Error('SQLITE_CONSTRAINT: INSERT INTO events failed')
      },
      async deleteById() {
        throw new Error('SQLITE_IOERR: DELETE FROM events failed')
      },
    }

    const checks: Array<() => Promise<unknown>> = [
      () => listEvents({ repository: failingRepo }),
      () => getEventById(1, { repository: failingRepo }),
      () =>
        createEvent(
          teacher,
          {
            title: 'テスト',
            eventDate: '2027-01-20',
            startTime: null,
            endTime: null,
            location: null,
            description: null,
          },
          { repository: failingRepo },
        ),
      () => deleteEvent(teacher, 1, { repository: failingRepo }),
    ]

    for (const run of checks) {
      await assert.rejects(run, (err: unknown) => {
        const info = getErrorInfo(err)
        assert.equal(info.statusCode, 500)
        assert.equal(info.statusMessage, 'Internal Server Error')
        assert.equal(info.message, 'サーバー内部でエラーが発生しました')
        assert.equal(info.data?.code, 'INTERNAL_ERROR')
        assert.equal(info.message?.includes('SQLITE'), false)
        return true
      })
    }
  })
})

describe('API handlers (/api/events, /api/events/[id])', () => {
  it('認証・権限・バリデーション・作成・一覧・詳細・削除の一連フローが規約どおりに動作する', async () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'ai-app-events-test-'))
    const dbUrl = `file:${join(tempDir, 'test.db')}`
    const globalObj = globalThis as Record<string, unknown>
    const prevUseRuntimeConfig = globalObj.useRuntimeConfig

    globalObj.useRuntimeConfig = () => ({
      databaseUrl: dbUrl,
    })

    const db = useDb()
    try {
      await applySchema(db)
      await seedDatabase(db)

      // 1. 未認証でも GET /api/events は 200 で空一覧を返す
      const initialList = await eventsGetHandler(
        createMockEvent({ method: 'GET', url: '/api/events' }),
      )
      assert.equal(eventListResponseSchema.safeParse(initialList).success, true)
      assert.deepEqual(initialList, { items: [] })

      // 2. 未認証の POST /api/events は 401 UNAUTHORIZED
      await assert.rejects(
        () =>
          eventsPostHandler(
            createMockEvent({
              method: 'POST',
              url: '/api/events',
              body: JSON.stringify({
                title: '無認証テスト',
                eventDate: '2027-01-20',
              }),
            }),
          ),
        (err: unknown) => {
          const info = getErrorInfo(err)
          assert.equal(info.statusCode, 401)
          assert.equal(info.statusMessage, 'Unauthorized')
          assert.equal(info.data?.code, 'UNAUTHORIZED')
          return true
        },
      )

      // 3. 生徒（Linh: id=2）でログインし、POST /api/events -> 403 FORBIDDEN
      const studentLoginEvent = createMockEvent({
        method: 'POST',
        url: '/api/session',
        body: JSON.stringify({ userId: 2 }),
      })
      await sessionPostHandler(studentLoginEvent)
      const studentCookie = extractCookiePair(getSetCookieHeaders(studentLoginEvent)[0] ?? '')
      assert.ok(studentCookie)

      await assert.rejects(
        () =>
          eventsPostHandler(
            createMockEvent({
              method: 'POST',
              url: '/api/events',
              cookie: studentCookie,
              body: JSON.stringify({
                title: '生徒の作成試行',
                eventDate: '2027-01-20',
              }),
            }),
          ),
        (err: unknown) => {
          const info = getErrorInfo(err)
          assert.equal(info.statusCode, 403)
          assert.equal(info.statusMessage, 'Forbidden')
          assert.equal(info.data?.code, 'FORBIDDEN')
          return true
        },
      )

      // 4. 先生（佐藤先生: id=1）でログイン
      const teacherLoginEvent = createMockEvent({
        method: 'POST',
        url: '/api/session',
        body: JSON.stringify({ userId: 1 }),
      })
      await sessionPostHandler(teacherLoginEvent)
      const teacherCookie = extractCookiePair(getSetCookieHeaders(teacherLoginEvent)[0] ?? '')
      assert.ok(teacherCookie)

      // 5. 不正 JSON は 400 VALIDATION_ERROR
      await assert.rejects(
        () =>
          eventsPostHandler(
            createMockEvent({
              method: 'POST',
              url: '/api/events',
              cookie: teacherCookie,
              body: '{invalid-json',
            }),
          ),
        (err: unknown) => {
          const info = getErrorInfo(err)
          assert.equal(info.statusCode, 400)
          assert.equal(info.statusMessage, 'Bad Request')
          assert.equal(info.data?.code, 'VALIDATION_ERROR')
          return true
        },
      )

      // 6. 実在しない日付や時刻逆転は 400 VALIDATION_ERROR
      await assert.rejects(
        () =>
          eventsPostHandler(
            createMockEvent({
              method: 'POST',
              url: '/api/events',
              cookie: teacherCookie,
              body: JSON.stringify({
                title: '不正日付',
                eventDate: '2027-02-30',
              }),
            }),
          ),
        (err: unknown) => {
          const info = getErrorInfo(err)
          assert.equal(info.statusCode, 400)
          assert.equal(info.data?.code, 'VALIDATION_ERROR')
          return true
        },
      )

      // 6b. 終了時刻だけの指定は 400 VALIDATION_ERROR
      await assert.rejects(
        () =>
          eventsPostHandler(
            createMockEvent({
              method: 'POST',
              url: '/api/events',
              cookie: teacherCookie,
              body: JSON.stringify({
                title: '終了時刻のみ',
                eventDate: '2027-01-20',
                endTime: '17:00',
              }),
            }),
          ),
        (err: unknown) => {
          const info = getErrorInfo(err)
          assert.equal(info.statusCode, 400)
          assert.equal(info.data?.code, 'VALIDATION_ERROR')
          return true
        },
      )

      // 7. 先生 Cookie で 2 件作成（201 Created、クライアント送信の authorId は無視され actor.id=1 になる）
      const createEvent1 = createMockEvent({
        method: 'POST',
        url: '/api/events',
        cookie: teacherCookie,
        body: JSON.stringify({
          authorId: 2, // 偽装試行（無視されること）
          title: '  冬休み明けテスト  ',
          eventDate: '2027-01-20',
          startTime: '10:00',
          endTime: '12:00',
          location: '  3階 教室A  ',
          description: '  筆記用具・学生証を持参\r\n遅刻厳禁  ',
        }),
      })
      const created1 = await eventsPostHandler(createEvent1)
      assert.equal(createEvent1.node.res.statusCode, 201)
      assert.equal(eventItemSchema.safeParse(created1).success, true)
      assert.equal(created1.authorId, 1)
      assert.equal(created1.authorName, '佐藤先生')
      assert.equal(created1.authorRole, 'teacher')
      assert.equal(created1.title, '冬休み明けテスト')
      assert.equal(created1.location, '3階 教室A')
      assert.equal(created1.description, '筆記用具・学生証を持参\n遅刻厳禁')

      const createEvent2 = createMockEvent({
        method: 'POST',
        url: '/api/events',
        cookie: teacherCookie,
        body: JSON.stringify({
          title: '文化祭準備日',
          eventDate: '2027-01-20',
          startTime: '  ',
          endTime: null,
        }),
      })
      const created2 = await eventsPostHandler(createEvent2)
      assert.equal(createEvent2.node.res.statusCode, 201)
      assert.equal(created2.startTime, null)
      assert.equal(created2.endTime, null)
      assert.equal(created2.location, null)
      assert.equal(created2.description, null)

      // 8. 一覧取得（未認証・生徒どちらでも可、同日終日行事が先頭に来る）
      const listRes = await eventsGetHandler(
        createMockEvent({ method: 'GET', url: '/api/events', cookie: studentCookie }),
      )
      assert.equal(eventListResponseSchema.safeParse(listRes).success, true)
      assert.deepEqual(
        listRes.items.map(e => e.id),
        [created2.id, created1.id],
      )

      // 9. 詳細取得（正常・不正 ID 400・不存在 ID 404）
      const detailRes = await eventGetHandler(
        createMockEvent({
          method: 'GET',
          url: `/api/events/${created1.id}`,
          params: { id: String(created1.id) },
        }),
      )
      assert.deepEqual(detailRes, created1)

      for (const badId of ['0', '-5', '1.5', '1abc', '9007199254740992']) {
        await assert.rejects(
          () =>
            eventGetHandler(
              createMockEvent({
                method: 'GET',
                url: `/api/events/${badId}`,
                params: { id: badId },
              }),
            ),
          (err: unknown) => {
            const info = getErrorInfo(err)
            assert.equal(info.statusCode, 400)
            assert.equal(info.statusMessage, 'Bad Request')
            assert.equal(info.data?.code, 'VALIDATION_ERROR')
            return true
          },
        )
      }

      await assert.rejects(
        () =>
          eventGetHandler(
            createMockEvent({
              method: 'GET',
              url: '/api/events/9999',
              params: { id: '9999' },
            }),
          ),
        (err: unknown) => {
          const info = getErrorInfo(err)
          assert.equal(info.statusCode, 404)
          assert.equal(info.statusMessage, 'Not Found')
          assert.equal(info.data?.code, 'EVENT_NOT_FOUND')
          return true
        },
      )

      // 10. 削除（未認証 401 -> 生徒 403 -> 先生不正 ID 400 -> 先生不存在 404 -> 先生成功 200 -> 再取得 404）
      await assert.rejects(
        () =>
          eventDeleteHandler(
            createMockEvent({
              method: 'DELETE',
              url: `/api/events/${created1.id}`,
              params: { id: String(created1.id) },
            }),
          ),
        (err: unknown) => {
          assert.equal(getErrorInfo(err).statusCode, 401)
          assert.equal(getErrorInfo(err).data?.code, 'UNAUTHORIZED')
          return true
        },
      )

      await assert.rejects(
        () =>
          eventDeleteHandler(
            createMockEvent({
              method: 'DELETE',
              url: `/api/events/${created1.id}`,
              cookie: studentCookie,
              params: { id: String(created1.id) },
            }),
          ),
        (err: unknown) => {
          assert.equal(getErrorInfo(err).statusCode, 403)
          assert.equal(getErrorInfo(err).data?.code, 'FORBIDDEN')
          return true
        },
      )

      await assert.rejects(
        () =>
          eventDeleteHandler(
            createMockEvent({
              method: 'DELETE',
              url: '/api/events/1abc',
              cookie: teacherCookie,
              params: { id: '1abc' },
            }),
          ),
        (err: unknown) => {
          assert.equal(getErrorInfo(err).statusCode, 400)
          assert.equal(getErrorInfo(err).data?.code, 'VALIDATION_ERROR')
          return true
        },
      )

      await assert.rejects(
        () =>
          eventDeleteHandler(
            createMockEvent({
              method: 'DELETE',
              url: '/api/events/9999',
              cookie: teacherCookie,
              params: { id: '9999' },
            }),
          ),
        (err: unknown) => {
          assert.equal(getErrorInfo(err).statusCode, 404)
          assert.equal(getErrorInfo(err).data?.code, 'EVENT_NOT_FOUND')
          return true
        },
      )

      const deleteRes = await eventDeleteHandler(
        createMockEvent({
          method: 'DELETE',
          url: `/api/events/${created1.id}`,
          cookie: teacherCookie,
          params: { id: String(created1.id) },
        }),
      )
      assert.equal(deleteEventResponseSchema.safeParse(deleteRes).success, true)
      assert.deepEqual(deleteRes, { deletedId: created1.id })

      // 削除後の再取得・再削除は 404 EVENT_NOT_FOUND
      await assert.rejects(
        () =>
          eventGetHandler(
            createMockEvent({
              method: 'GET',
              url: `/api/events/${created1.id}`,
              params: { id: String(created1.id) },
            }),
          ),
        (err: unknown) => {
          assert.equal(getErrorInfo(err).statusCode, 404)
          assert.equal(getErrorInfo(err).data?.code, 'EVENT_NOT_FOUND')
          return true
        },
      )

      const afterDeleteList = await eventsGetHandler(
        createMockEvent({ method: 'GET', url: '/api/events' }),
      )
      assert.deepEqual(
        afterDeleteList.items.map(e => e.id),
        [created2.id],
      )
    }
    finally {
      db.$client.close()
      rmSync(tempDir, { recursive: true, force: true })
      if (prevUseRuntimeConfig === undefined) {
        delete globalObj.useRuntimeConfig
      }
      else {
        globalObj.useRuntimeConfig = prevUseRuntimeConfig
      }
    }
  })
})
