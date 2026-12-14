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
import { createEvent, type H3Event } from 'h3'
import {
  activeSessionResponseSchema,
  createSessionRequestSchema,
  sessionResponseSchema,
} from '#shared/schemas/session'
import {
  userIdSchema,
  userListResponseSchema,
  type User,
} from '#shared/schemas/user'
import sessionDeleteHandler from '../server/api/session.delete'
import sessionGetHandler from '../server/api/session.get'
import sessionPostHandler from '../server/api/session.post'
import usersGetHandler from '../server/api/users.get'
import { type AppDatabase, createDb, enableForeignKeys, useDb } from '../server/db'
import * as schema from '../server/db/schema'
import { users } from '../server/db/schema'
import { seedDatabase } from '../server/db/seed'
import {
  createUserRepository,
  type UserRepository,
} from '../server/repositories/userRepository'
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
} from '../server/services/authorizationService'
import {
  findUserById,
  getUserByIdOrThrow,
  listUsers,
} from '../server/services/userService'
import {
  clearSessionCookie,
  getCurrentUser,
  isSecureRequest,
  parseSessionUserId,
  requireTeacher,
  requireUser,
  SESSION_COOKIE_MAX_AGE_SECONDS,
  SESSION_COOKIE_NAME,
  setSessionCookie,
} from '../server/utils/auth'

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
  headers?: Record<string, string>
  encrypted?: boolean
}

function createMockEvent(options: MockEventOptions = {}): H3Event {
  const socket = new Socket() as Socket & { encrypted?: boolean }
  if (options.encrypted) {
    socket.encrypted = true
  }
  const req = new IncomingMessage(socket)
  req.method = options.method ?? 'GET'
  req.url = options.url ?? '/api/session'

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

  return createEvent(req, res)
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
    data?: { code?: string, issues?: unknown[] }
  }
}

describe('shared/schemas/session & shared/schemas/user', () => {
  it('createSessionRequestSchema が正の整数の userId を受け入れ、不正値を拒否する', () => {
    const valid = createSessionRequestSchema.safeParse({ userId: 1 })
    assert.equal(valid.success, true)
    assert.deepEqual(valid.data, { userId: 1 })

    for (const invalidId of [0, -1, 1.5, '1', null, undefined, Number.MAX_SAFE_INTEGER + 1]) {
      const parsed = createSessionRequestSchema.safeParse({ userId: invalidId })
      assert.equal(parsed.success, false)
      assert.equal(
        parsed.error.issues[0]?.message,
        'ユーザーIDは正の整数で指定してください',
      )
    }

    for (const invalidBody of [undefined, null, '1', 123, []]) {
      const parsed = createSessionRequestSchema.safeParse(invalidBody)
      assert.equal(parsed.success, false)
      assert.equal(
        parsed.error.issues[0]?.message,
        'リクエスト形式が正しくありません',
      )
    }
  })

  it('userIdSchema / userListResponseSchema / sessionResponseSchema / activeSessionResponseSchema が期待通り検証する', () => {
    assert.equal(userIdSchema.safeParse(42).success, true)
    assert.equal(userIdSchema.safeParse(0).success, false)

    const sampleUser: User = {
      id: 1,
      name: '佐藤先生',
      role: 'teacher',
      createdAt: '2026-12-14T00:00:00.000Z',
    }

    assert.equal(userListResponseSchema.safeParse({ items: [sampleUser] }).success, true)
    assert.equal(sessionResponseSchema.safeParse({ user: null }).success, true)
    assert.equal(sessionResponseSchema.safeParse({ user: sampleUser }).success, true)
    assert.equal(activeSessionResponseSchema.safeParse({ user: sampleUser }).success, true)
    assert.equal(activeSessionResponseSchema.safeParse({ user: null }).success, false)
  })
})

describe('server/repositories/userRepository', () => {
  it('findAll が ID 昇順で全ユーザーを返し、findById が単一ユーザーまたは null を返す', async () => {
    const db = await createTestDb({ seed: false })
    try {
      await db.insert(users).values([
        { id: 30, name: '田中', role: 'student' },
        { id: 10, name: '佐藤先生', role: 'teacher' },
        { id: 20, name: 'Linh', role: 'student' },
      ])

      const repository = createUserRepository(db)
      const all = await repository.findAll()
      assert.deepEqual(
        all.map(u => ({ id: u.id, name: u.name, role: u.role })),
        [
          { id: 10, name: '佐藤先生', role: 'teacher' },
          { id: 20, name: 'Linh', role: 'student' },
          { id: 30, name: '田中', role: 'student' },
        ],
      )

      const found = await repository.findById(20)
      assert.equal(found?.id, 20)
      assert.equal(found?.name, 'Linh')
      assert.equal(found?.role, 'student')

      const missing = await repository.findById(999)
      assert.equal(missing, null)
    }
    finally {
      db.$client.close()
    }
  })
})

describe('server/services/userService', () => {
  it('listUsers・findUserById・getUserByIdOrThrow の正常系および 404 エラー', async () => {
    const db = await createTestDb()
    try {
      const repository = createUserRepository(db)

      const list = await listUsers({ repository })
      assert.equal(list.items.length, 3)
      assert.deepEqual(
        list.items.map(u => u.id),
        [1, 2, 3],
      )

      const found = await findUserById(1, { repository })
      assert.equal(found?.name, '佐藤先生')
      assert.equal(found?.role, 'teacher')

      const notFound = await findUserById(999, { repository })
      assert.equal(notFound, null)

      const user = await getUserByIdOrThrow(2, { repository })
      assert.equal(user.name, 'Linh')

      await assert.rejects(
        () => getUserByIdOrThrow(999, { repository }),
        (err: unknown) => {
          const info = getErrorInfo(err)
          assert.equal(info.statusCode, 404)
          assert.equal(info.statusMessage, 'Not Found')
          assert.equal(info.message, '指定されたユーザーが見つかりませんでした')
          assert.equal(info.data?.code, 'USER_NOT_FOUND')
          return true
        },
      )
    }
    finally {
      db.$client.close()
    }
  })

  it('DB 例外発生時は生 SQL を漏洩せず 500 Internal Server Error を返す', async () => {
    const failingRepo: UserRepository = {
      async findAll() {
        throw new Error('SQLITE_ERROR: SELECT * FROM users failed')
      },
      async findById() {
        throw new Error('SQLITE_BUSY: database is locked')
      },
    }

    await assert.rejects(
      () => listUsers({ repository: failingRepo }),
      (err: unknown) => {
        const info = getErrorInfo(err)
        assert.equal(info.statusCode, 500)
        assert.equal(info.statusMessage, 'Internal Server Error')
        assert.equal(info.message, 'サーバー内部でエラーが発生しました')
        assert.equal(info.data?.code, 'INTERNAL_ERROR')
        assert.equal(info.message?.includes('SQLITE'), false)
        return true
      },
    )

    await assert.rejects(
      () => findUserById(1, { repository: failingRepo }),
      (err: unknown) => {
        const info = getErrorInfo(err)
        assert.equal(info.statusCode, 500)
        assert.equal(info.statusMessage, 'Internal Server Error')
        assert.equal(info.data?.code, 'INTERNAL_ERROR')
        assert.equal(info.message?.includes('SQLITE'), false)
        return true
      },
    )
  })
})

describe('server/services/authorizationService', () => {
  const teacher: User = {
    id: 1,
    name: '佐藤先生',
    role: 'teacher',
    createdAt: '2026-12-14T00:00:00.000Z',
  }
  const studentLinh: User = {
    id: 2,
    name: 'Linh',
    role: 'student',
    createdAt: '2026-12-14T00:00:00.000Z',
  }
  const studentTanaka: User = {
    id: 3,
    name: '田中',
    role: 'student',
    createdAt: '2026-12-14T00:00:00.000Z',
  }

  it('重要お知らせ作成・行事作成・行事削除は先生のみ許可し、生徒には 403 Forbidden を返す', () => {
    assert.equal(isTeacher(teacher), true)
    assert.equal(isTeacher(studentLinh), false)
    assert.equal(canCreateImportantPost(teacher), true)
    assert.equal(canCreateImportantPost(studentLinh), false)
    assert.equal(canCreateEvent(teacher), true)
    assert.equal(canCreateEvent(studentLinh), false)
    assert.equal(canDeleteEvent(teacher), true)
    assert.equal(canDeleteEvent(studentLinh), false)

    assert.doesNotThrow(() => assertTeacher(teacher))
    assert.doesNotThrow(() => assertCanCreateImportantPost(teacher))
    assert.doesNotThrow(() => assertCanCreateEvent(teacher))
    assert.doesNotThrow(() => assertCanDeleteEvent(teacher))

    for (const [fn, expectedMessage] of [
      [() => assertTeacher(studentLinh), 'この操作を行う権限がありません'],
      [() => assertCanCreateImportantPost(studentLinh), '重要なお知らせは先生のみ作成できます'],
      [() => assertCanCreateEvent(studentLinh), '行事の作成は先生のみ行えます'],
      [() => assertCanDeleteEvent(studentLinh), '行事の削除は先生のみ行えます'],
    ] as const) {
      assert.throws(fn, (err: unknown) => {
        const info = getErrorInfo(err)
        assert.equal(info.statusCode, 403)
        assert.equal(info.statusMessage, 'Forbidden')
        assert.equal(info.message, expectedMessage)
        assert.equal(info.data?.code, 'FORBIDDEN')
        return true
      })
    }
  })

  it('投稿削除は本人または先生を許可し、他生徒による削除を 403 Forbidden で拒否する', () => {
    // 本人（生徒が自分の投稿）
    assert.equal(canDeletePost(studentLinh, studentLinh.id), true)
    assert.doesNotThrow(() => assertCanDeletePost(studentLinh, studentLinh.id))

    // 先生による生徒の投稿削除・自分の投稿削除
    assert.equal(canDeletePost(teacher, studentLinh.id), true)
    assert.equal(canDeletePost(teacher, teacher.id), true)
    assert.doesNotThrow(() => assertCanDeletePost(teacher, studentLinh.id))
    assert.doesNotThrow(() => assertCanDeletePost(teacher, teacher.id))

    // 他生徒の投稿削除は拒否
    assert.equal(canDeletePost(studentLinh, studentTanaka.id), false)
    assert.equal(canDeletePost(studentLinh, teacher.id), false)

    for (const targetAuthorId of [studentTanaka.id, teacher.id]) {
      assert.throws(
        () => assertCanDeletePost(studentLinh, targetAuthorId),
        (err: unknown) => {
          const info = getErrorInfo(err)
          assert.equal(info.statusCode, 403)
          assert.equal(info.statusMessage, 'Forbidden')
          assert.equal(info.message, 'この投稿を削除する権限がありません')
          assert.equal(info.data?.code, 'FORBIDDEN')
          return true
        },
      )
    }
  })
})

describe('server/utils/auth (Cookie, セッション, 認証ヘルパー)', () => {
  it('parseSessionUserId が正の安全な整数文字列のみを受け入れ、改ざん値をすべて拒否する', () => {
    assert.equal(parseSessionUserId('1'), 1)
    assert.equal(parseSessionUserId('12345'), 12345)

    for (const raw of [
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
      '1; role=teacher',
      '1 OR 1=1',
      'NaN',
      'Infinity',
      '9007199254740993', // MAX_SAFE_INTEGER + 2
    ]) {
      assert.equal(parseSessionUserId(raw), null, `Expected null for ${String(raw)}`)
    }
  })

  it('localhost HTTP 環境では Secure 属性を付けず、HTTPS 判定時のみ Secure 属性を付与する', () => {
    const httpEvent = createMockEvent({ url: '/api/session' })
    assert.equal(isSecureRequest(httpEvent), false)
    setSessionCookie(httpEvent, 2)

    const httpCookies = getSetCookieHeaders(httpEvent)
    assert.equal(httpCookies.length, 1)
    const httpCookie = httpCookies[0]!
    assert.match(httpCookie, new RegExp(`^${SESSION_COOKIE_NAME}=2`))
    assert.match(httpCookie, /HttpOnly/i)
    assert.match(httpCookie, /SameSite=Lax/i)
    assert.match(httpCookie, /Path=\//i)
    assert.match(httpCookie, new RegExp(`Max-Age=${SESSION_COOKIE_MAX_AGE_SECONDS}`, 'i'))
    assert.equal(/;\s*Secure/i.test(httpCookie), false)

    const httpsProxyEvent = createMockEvent({
      headers: { 'x-forwarded-proto': 'https, http' },
    })
    assert.equal(isSecureRequest(httpsProxyEvent), true)
    setSessionCookie(httpsProxyEvent, 1)
    assert.equal(/;\s*Secure/i.test(getSetCookieHeaders(httpsProxyEvent)[0] ?? ''), true)

    const tlsEvent = createMockEvent({ encrypted: true })
    assert.equal(isSecureRequest(tlsEvent), true)
    clearSessionCookie(tlsEvent)
    const cleared = getSetCookieHeaders(tlsEvent)[0] ?? ''
    assert.match(cleared, /Max-Age=0/i)
    assert.match(cleared, /;\s*Secure/i)
  })

  it('未認証・改ざん Cookie・存在しない userId に対して安全に null / 401 を返し、不正 Cookie を掃除する', async () => {
    const db = await createTestDb()
    try {
      const repository = createUserRepository(db)

      // 1. Cookie 未設定
      const unauthEvent = createMockEvent()
      assert.equal(await getCurrentUser(unauthEvent, { repository }), null)
      assert.equal(getSetCookieHeaders(unauthEvent).length, 0)

      await assert.rejects(
        () => requireUser(createMockEvent(), { repository }),
        (err: unknown) => {
          const info = getErrorInfo(err)
          assert.equal(info.statusCode, 401)
          assert.equal(info.statusMessage, 'Unauthorized')
          assert.equal(info.message, 'ログインが必要です')
          assert.equal(info.data?.code, 'UNAUTHORIZED')
          return true
        },
      )

      await assert.rejects(
        () => requireTeacher(createMockEvent(), { repository }),
        (err: unknown) => {
          const info = getErrorInfo(err)
          assert.equal(info.statusCode, 401)
          assert.equal(info.data?.code, 'UNAUTHORIZED')
          return true
        },
      )

      // 2. 改ざん Cookie（非数値）
      const tamperedEvent = createMockEvent({
        cookie: `${SESSION_COOKIE_NAME}=1_tampered`,
      })
      assert.equal(await getCurrentUser(tamperedEvent, { repository }), null)
      assert.match(getSetCookieHeaders(tamperedEvent)[0] ?? '', /Max-Age=0/i)

      // 3. DB に存在しない userId
      const missingUserEvent = createMockEvent({
        cookie: `${SESSION_COOKIE_NAME}=999`,
      })
      assert.equal(await getCurrentUser(missingUserEvent, { repository }), null)
      assert.match(getSetCookieHeaders(missingUserEvent)[0] ?? '', /Max-Age=0/i)

      await assert.rejects(
        () =>
          requireUser(
            createMockEvent({ cookie: `${SESSION_COOKIE_NAME}=999` }),
            { repository },
          ),
        (err: unknown) => {
          assert.equal(getErrorInfo(err).statusCode, 401)
          return true
        },
      )
    }
    finally {
      db.$client.close()
    }
  })

  it('毎リクエスト DB を再参照し、ロール変更やユーザー削除が同じ Cookie の次リクエストへ即座に反映される', async () => {
    const db = await createTestDb()
    try {
      const repository = createUserRepository(db)

      // 初期状態：id=1（佐藤先生）は teacher
      const teacherUser = await requireTeacher(
        createMockEvent({ cookie: `${SESSION_COOKIE_NAME}=1` }),
        { repository },
      )
      assert.equal(teacherUser.id, 1)
      assert.equal(teacherUser.role, 'teacher')

      // id=2（Linh）は student なので requireUser は通過、requireTeacher は 403
      const studentUser = await requireUser(
        createMockEvent({ cookie: `${SESSION_COOKIE_NAME}=2` }),
        { repository },
      )
      assert.equal(studentUser.id, 2)
      assert.equal(studentUser.role, 'student')

      await assert.rejects(
        () =>
          requireTeacher(
            createMockEvent({ cookie: `${SESSION_COOKIE_NAME}=2` }),
            { repository },
          ),
        (err: unknown) => {
          const info = getErrorInfo(err)
          assert.equal(info.statusCode, 403)
          assert.equal(info.statusMessage, 'Forbidden')
          assert.equal(info.message, 'この操作は先生のみ実行できます')
          assert.equal(info.data?.code, 'FORBIDDEN')
          return true
        },
      )

      // DB 側で id=1 のロールを teacher -> student へ変更
      await db.update(users).set({ role: 'student' }).where(eq(users.id, 1))

      // 同じ Cookie=1 でも再参照により student となり requireTeacher が 403 になる
      const demotedUser = await getCurrentUser(
        createMockEvent({ cookie: `${SESSION_COOKIE_NAME}=1` }),
        { repository },
      )
      assert.equal(demotedUser?.role, 'student')

      await assert.rejects(
        () =>
          requireTeacher(
            createMockEvent({ cookie: `${SESSION_COOKIE_NAME}=1` }),
            { repository },
          ),
        (err: unknown) => {
          assert.equal(getErrorInfo(err).statusCode, 403)
          return true
        },
      )

      // DB 側で id=3（田中）を削除
      await db.delete(users).where(eq(users.id, 3))

      const deletedUserEvent = createMockEvent({
        cookie: `${SESSION_COOKIE_NAME}=3`,
      })
      assert.equal(await getCurrentUser(deletedUserEvent, { repository }), null)
      assert.match(getSetCookieHeaders(deletedUserEvent)[0] ?? '', /Max-Age=0/i)

      await assert.rejects(
        () =>
          requireUser(
            createMockEvent({ cookie: `${SESSION_COOKIE_NAME}=3` }),
            { repository },
          ),
        (err: unknown) => {
          assert.equal(getErrorInfo(err).statusCode, 401)
          return true
        },
      )
    }
    finally {
      db.$client.close()
    }
  })
})

describe('API handlers (/api/users, /api/session)', () => {
  it('GET /api/users・GET/POST/DELETE /api/session の一連フローが統一契約どおりに動作する', async () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'ai-app-auth-test-'))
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

      // 1. GET /api/users
      const usersRes = await usersGetHandler(
        createMockEvent({ method: 'GET', url: '/api/users' }),
      )
      assert.equal(userListResponseSchema.safeParse(usersRes).success, true)
      assert.deepEqual(
        usersRes.items.map(u => ({ id: u.id, name: u.name, role: u.role })),
        [
          { id: 1, name: '佐藤先生', role: 'teacher' },
          { id: 2, name: 'Linh', role: 'student' },
          { id: 3, name: '田中', role: 'student' },
        ],
      )

      // 2. GET /api/session（未ログイン）
      const initialSession = await sessionGetHandler(
        createMockEvent({ method: 'GET', url: '/api/session' }),
      )
      assert.deepEqual(initialSession, { user: null })

      // 3. POST /api/session（入力不正 -> 400）
      await assert.rejects(
        () =>
          sessionPostHandler(
            createMockEvent({
              method: 'POST',
              url: '/api/session',
              body: JSON.stringify({ userId: 'not-a-number' }),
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

      // 4. POST /api/session（存在しないユーザー -> 404・Cookie 発行なし）
      const missingPostEvent = createMockEvent({
        method: 'POST',
        url: '/api/session',
        body: JSON.stringify({ userId: 999 }),
      })
      await assert.rejects(
        () => sessionPostHandler(missingPostEvent),
        (err: unknown) => {
          const info = getErrorInfo(err)
          assert.equal(info.statusCode, 404)
          assert.equal(info.statusMessage, 'Not Found')
          assert.equal(info.data?.code, 'USER_NOT_FOUND')
          return true
        },
      )
      assert.equal(getSetCookieHeaders(missingPostEvent).length, 0)

      // 5. POST /api/session（Linh へ切替 -> 200 & Set-Cookie）
      const loginEvent = createMockEvent({
        method: 'POST',
        url: '/api/session',
        body: JSON.stringify({ userId: 2 }),
      })
      const loginRes = await sessionPostHandler(loginEvent)
      assert.equal(activeSessionResponseSchema.safeParse(loginRes).success, true)
      assert.equal(loginRes.user.id, 2)
      assert.equal(loginRes.user.name, 'Linh')
      assert.equal(loginRes.user.role, 'student')

      const setCookie = getSetCookieHeaders(loginEvent)[0]
      assert.ok(setCookie, 'Set-Cookie header should be issued')
      assert.match(setCookie, /HttpOnly/i)
      assert.match(setCookie, /SameSite=Lax/i)
      assert.match(setCookie, /Path=\//i)
      assert.equal(/;\s*Secure/i.test(setCookie), false)

      // 6. 発行された Cookie で GET /api/session を呼ぶ -> Linh が返る
      const cookiePair = extractCookiePair(setCookie)
      const activeSession = await sessionGetHandler(
        createMockEvent({
          method: 'GET',
          url: '/api/session',
          cookie: cookiePair,
        }),
      )
      assert.equal(activeSession.user?.id, 2)
      assert.equal(activeSession.user?.name, 'Linh')

      // 7. POST /api/session で佐藤先生（id=1）へ切替 -> Cookie 更新
      const switchEvent = createMockEvent({
        method: 'POST',
        url: '/api/session',
        cookie: cookiePair,
        body: JSON.stringify({ userId: 1 }),
      })
      const switchRes = await sessionPostHandler(switchEvent)
      assert.equal(switchRes.user.id, 1)
      assert.equal(switchRes.user.role, 'teacher')

      const switchedCookiePair = extractCookiePair(
        getSetCookieHeaders(switchEvent)[0] ?? '',
      )
      const switchedSession = await sessionGetHandler(
        createMockEvent({
          method: 'GET',
          url: '/api/session',
          cookie: switchedCookiePair,
        }),
      )
      assert.equal(switchedSession.user?.id, 1)
      assert.equal(switchedSession.user?.role, 'teacher')

      // 8. DELETE /api/session（ログイン時・未設定時ともに冪等に { user: null } と削除 Cookie）
      const logoutEvent = createMockEvent({
        method: 'DELETE',
        url: '/api/session',
        cookie: switchedCookiePair,
      })
      const logoutRes = await sessionDeleteHandler(logoutEvent)
      assert.deepEqual(logoutRes, { user: null })
      assert.match(getSetCookieHeaders(logoutEvent)[0] ?? '', /Max-Age=0/i)

      const idempotentLogoutEvent = createMockEvent({
        method: 'DELETE',
        url: '/api/session',
      })
      const idempotentLogoutRes = await sessionDeleteHandler(idempotentLogoutEvent)
      assert.deepEqual(idempotentLogoutRes, { user: null })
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
