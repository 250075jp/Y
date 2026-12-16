import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { asc, eq, sql } from 'drizzle-orm'
import {
  generateSQLiteDrizzleJson,
  generateSQLiteMigration,
} from 'drizzle-kit/api'
import {
  USER_ROLES,
  userRoleSchema,
  userSchema,
} from '#shared/schemas/user'
import { type AppDatabase, createDb, enableForeignKeys } from '../server/db'
import * as schema from '../server/db/schema'
import { events, posts, users } from '../server/db/schema'
import { createEventRequestSchema } from '#shared/schemas/event'
import { SEED_EVENTS, SEED_USERS, seedDatabase, seedEvents } from '../server/db/seed'

function isForeignKeyError(err: unknown): boolean {
  let current: unknown = err
  while (current && typeof current === 'object') {
    const message = 'message' in current ? String(current.message) : ''
    if (/FOREIGN KEY constraint failed/i.test(message)) {
      return true
    }
    current = 'cause' in current ? current.cause : undefined
  }
  return false
}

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

async function createTestDb(options?: { enableForeignKeys?: boolean }): Promise<AppDatabase> {
  const db = createDb('file::memory:')

  const statements = await getSchemaStatements()
  for (const statement of statements) {
    await db.run(sql.raw(statement))
  }

  if (options?.enableForeignKeys !== false) {
    await enableForeignKeys(db)
  }

  return db
}

describe('shared/schemas/user', () => {
  it('USER_ROLES と userRoleSchema が teacher / student のみを受け入れる', () => {
    assert.deepEqual([...USER_ROLES], ['teacher', 'student'])

    for (const role of USER_ROLES) {
      const parsed = userRoleSchema.safeParse(role)
      assert.equal(parsed.success, true)
      assert.equal(parsed.data, role)
    }

    for (const invalidRole of ['admin', 'guest', '', null, undefined, 123]) {
      const parsed = userRoleSchema.safeParse(invalidRole)
      assert.equal(parsed.success, false)
      assert.equal(parsed.error.issues[0]?.message, 'ユーザーロールが不正です')
    }
  })

  it('userSchema が正常なユーザーオブジェクトを受け入れ、name の前後空白を除去する', () => {
    const parsed = userSchema.safeParse({
      id: 1,
      name: '  佐藤先生  ',
      role: 'teacher',
      createdAt: '2026-12-11T00:00:00.000Z',
    })
    assert.equal(parsed.success, true)
    assert.deepEqual(parsed.data, {
      id: 1,
      name: '佐藤先生',
      role: 'teacher',
      createdAt: '2026-12-11T00:00:00.000Z',
    })
  })

  it('userSchema が不正な id・空の name・不正な role・空の createdAt・非オブジェクトを拒否する', () => {
    for (const invalidId of [0, -1, 1.5, '1', null]) {
      const parsed = userSchema.safeParse({
        id: invalidId,
        name: '佐藤先生',
        role: 'teacher',
        createdAt: '2026-12-11T00:00:00.000Z',
      })
      assert.equal(parsed.success, false)
      assert.equal(
        parsed.error.issues[0]?.message,
        'ユーザーIDは正の整数で指定してください',
      )
    }

    for (const invalidName of ['', '   ', '\t\n', 123]) {
      const parsed = userSchema.safeParse({
        id: 1,
        name: invalidName,
        role: 'student',
        createdAt: '2026-12-11T00:00:00.000Z',
      })
      assert.equal(parsed.success, false)
      assert.equal(parsed.error.issues[0]?.message, '表示名を入力してください')
    }

    const invalidRole = userSchema.safeParse({
      id: 1,
      name: 'Linh',
      role: 'principal',
      createdAt: '2026-12-11T00:00:00.000Z',
    })
    assert.equal(invalidRole.success, false)
    assert.equal(invalidRole.error.issues[0]?.message, 'ユーザーロールが不正です')

    for (const invalidCreatedAt of ['', null, 12345]) {
      const parsed = userSchema.safeParse({
        id: 1,
        name: '田中',
        role: 'student',
        createdAt: invalidCreatedAt,
      })
      assert.equal(parsed.success, false)
      assert.equal(parsed.error.issues[0]?.message, '作成日時が不正です')
    }

    for (const invalidObj of [undefined, null, 'user', 42, []]) {
      const parsed = userSchema.safeParse(invalidObj)
      assert.equal(parsed.success, false)
      assert.equal(
        parsed.error.issues[0]?.message,
        'ユーザー情報の形式が正しくありません',
      )
    }
  })
})

describe('server/db/schema CRUD & mapping', () => {
  it('users / posts / events の作成・取得・更新・物理削除ができる', async () => {
    const db = await createTestDb()
    try {
      // users: 作成・取得・更新
      const [createdUser] = await db
        .insert(users)
        .values({ name: '佐藤先生', role: 'teacher' })
        .returning()

      assert.ok(createdUser)
      assert.equal(createdUser.name, '佐藤先生')
      assert.equal(createdUser.role, 'teacher')
      assert.ok(!Number.isNaN(Date.parse(createdUser.createdAt)))

      await db
        .update(users)
        .set({ name: '佐藤 太郎 先生' })
        .where(eq(users.id, createdUser.id))

      const [updatedUser] = await db
        .select()
        .from(users)
        .where(eq(users.id, createdUser.id))
      assert.equal(updatedUser?.name, '佐藤 太郎 先生')

      // posts: 作成・取得・更新・物理削除
      const [createdPost] = await db
        .insert(posts)
        .values({
          authorId: createdUser.id,
          body: '明日は短縮授業です。',
          isImportant: true,
        })
        .returning()

      assert.ok(createdPost)
      assert.equal(createdPost.authorId, createdUser.id)
      assert.equal(createdPost.body, '明日は短縮授業です。')
      assert.equal(createdPost.isImportant, true)
      assert.ok(!Number.isNaN(Date.parse(createdPost.createdAt)))

      await db
        .update(posts)
        .set({ body: '明日は4限までです。', isImportant: false })
        .where(eq(posts.id, createdPost.id))

      const [updatedPost] = await db
        .select()
        .from(posts)
        .where(eq(posts.id, createdPost.id))
      assert.equal(updatedPost?.body, '明日は4限までです。')
      assert.equal(updatedPost?.isImportant, false)

      await db.delete(posts).where(eq(posts.id, createdPost.id))
      const remainingPosts = await db.select().from(posts)
      assert.equal(remainingPosts.length, 0)

      // events: 作成・取得・更新・物理削除
      const [createdEvent] = await db
        .insert(events)
        .values({
          authorId: createdUser.id,
          title: '避難訓練',
          eventDate: '2027-01-20',
          startTime: '10:00',
          endTime: '11:00',
          location: '校庭',
          description: 'ハンカチを持参してください。',
        })
        .returning()

      assert.ok(createdEvent)
      assert.equal(createdEvent.title, '避難訓練')
      assert.equal(createdEvent.eventDate, '2027-01-20')

      await db
        .update(events)
        .set({ location: '体育館', endTime: '11:30' })
        .where(eq(events.id, createdEvent.id))

      const [updatedEvent] = await db
        .select()
        .from(events)
        .where(eq(events.id, createdEvent.id))
      assert.equal(updatedEvent?.location, '体育館')
      assert.equal(updatedEvent?.endTime, '11:30')

      await db.delete(events).where(eq(events.id, createdEvent.id))
      const remainingEvents = await db.select().from(events)
      assert.equal(remainingEvents.length, 0)

      // 紐づく投稿・行事を削除した後はユーザーも物理削除できる
      await db.delete(users).where(eq(users.id, createdUser.id))
      const remainingUsers = await db.select().from(users)
      assert.equal(remainingUsers.length, 0)
    }
    finally {
      db.$client.close()
    }
  })

  it('posts.isImportant のデフォルト値が false であり true / false が boolean として往復変換される', async () => {
    const db = await createTestDb()
    try {
      const [teacher] = await db
        .insert(users)
        .values({ name: '佐藤先生', role: 'teacher' })
        .returning()
      assert.ok(teacher)

      const [defaultPost] = await db
        .insert(posts)
        .values({
          authorId: teacher.id,
          body: '通常の投稿です。',
        })
        .returning()

      const [importantPost] = await db
        .insert(posts)
        .values({
          authorId: teacher.id,
          body: '重要なお知らせです。',
          isImportant: true,
        })
        .returning()

      assert.ok(defaultPost)
      assert.ok(importantPost)
      assert.strictEqual(defaultPost.isImportant, false)
      assert.strictEqual(importantPost.isImportant, true)

      // SQLite 実値も 0 / 1 で格納されていることを確認
      const raw = await db.$client.execute(
        'SELECT id, is_important FROM posts ORDER BY id ASC',
      )
      assert.equal(raw.rows[0]?.is_important, 0)
      assert.equal(raw.rows[1]?.is_important, 1)

      await db
        .update(posts)
        .set({ isImportant: false })
        .where(eq(posts.id, importantPost.id))
      const [toggled] = await db
        .select()
        .from(posts)
        .where(eq(posts.id, importantPost.id))
      assert.strictEqual(toggled?.isImportant, false)
    }
    finally {
      db.$client.close()
    }
  })

  it('events の任意項目（startTime / endTime / location / description）が null でも文字列でも保存・取得できる', async () => {
    const db = await createTestDb()
    try {
      const [teacher] = await db
        .insert(users)
        .values({ name: '佐藤先生', role: 'teacher' })
        .returning()
      assert.ok(teacher)

      // 必須項目のみ（任意項目は未指定 -> null）
      const [minimalEvent] = await db
        .insert(events)
        .values({
          authorId: teacher.id,
          title: '創立記念日（休校）',
          eventDate: '2027-01-15',
        })
        .returning()

      assert.ok(minimalEvent)
      assert.strictEqual(minimalEvent.startTime, null)
      assert.strictEqual(minimalEvent.endTime, null)
      assert.strictEqual(minimalEvent.location, null)
      assert.strictEqual(minimalEvent.description, null)

      // 全項目に文字列を指定
      const [fullEvent] = await db
        .insert(events)
        .values({
          authorId: teacher.id,
          title: '文化祭準備',
          eventDate: '2027-01-25',
          startTime: '09:30',
          endTime: '15:00',
          location: '3号館 多目的ホール',
          description: '持ち物：上履き・筆記用具\n集合時間厳守でお願いします。',
        })
        .returning()

      assert.ok(fullEvent)
      assert.equal(fullEvent.startTime, '09:30')
      assert.equal(fullEvent.endTime, '15:00')
      assert.equal(fullEvent.location, '3号館 多目的ホール')
      assert.equal(
        fullEvent.description,
        '持ち物：上履き・筆記用具\n集合時間厳守でお願いします。',
      )

      // 文字列から明示的に null へ更新できること
      await db
        .update(events)
        .set({ startTime: null, endTime: null, location: null, description: null })
        .where(eq(events.id, fullEvent.id))

      const [clearedEvent] = await db
        .select()
        .from(events)
        .where(eq(events.id, fullEvent.id))
      assert.strictEqual(clearedEvent?.startTime, null)
      assert.strictEqual(clearedEvent?.endTime, null)
      assert.strictEqual(clearedEvent?.location, null)
      assert.strictEqual(clearedEvent?.description, null)
    }
    finally {
      db.$client.close()
    }
  })

  it('INNER JOIN で posts＋users・events＋users から authorId・authorName・authorRole をフラットに取得できる', async () => {
    const db = await createTestDb()
    try {
      await seedDatabase(db)

      await db.insert(posts).values([
        { authorId: 1, body: '提出物の締切は金曜日です。', isImportant: true },
        { authorId: 2, body: '昼休みに勉強会をしませんか？', isImportant: false },
      ])

      await db.insert(events).values({
        authorId: 1,
        title: '進路説明会',
        eventDate: '2027-01-22',
        startTime: '13:00',
        endTime: '14:30',
        location: '大講義室',
        description: '筆記用具と学生証を持参',
      })

      const joinedPosts = await db
        .select({
          id: posts.id,
          authorId: posts.authorId,
          authorName: users.name,
          authorRole: users.role,
          body: posts.body,
          isImportant: posts.isImportant,
          createdAt: posts.createdAt,
        })
        .from(posts)
        .innerJoin(users, eq(posts.authorId, users.id))
        .orderBy(asc(posts.id))

      assert.equal(joinedPosts.length, 2)
      assert.equal(joinedPosts[0]?.authorId, 1)
      assert.equal(joinedPosts[0]?.authorName, '佐藤先生')
      assert.equal(joinedPosts[0]?.authorRole, 'teacher')
      assert.equal(joinedPosts[0]?.isImportant, true)
      assert.equal(joinedPosts[1]?.authorId, 2)
      assert.equal(joinedPosts[1]?.authorName, 'Linh')
      assert.equal(joinedPosts[1]?.authorRole, 'student')
      assert.equal(joinedPosts[1]?.isImportant, false)

      const joinedEvents = await db
        .select({
          id: events.id,
          authorId: events.authorId,
          authorName: users.name,
          authorRole: users.role,
          title: events.title,
          eventDate: events.eventDate,
          startTime: events.startTime,
          endTime: events.endTime,
          location: events.location,
          description: events.description,
          createdAt: events.createdAt,
        })
        .from(events)
        .innerJoin(users, eq(events.authorId, users.id))

      assert.equal(joinedEvents.length, 1)
      assert.equal(joinedEvents[0]?.authorId, 1)
      assert.equal(joinedEvents[0]?.authorName, '佐藤先生')
      assert.equal(joinedEvents[0]?.authorRole, 'teacher')
      assert.equal(joinedEvents[0]?.title, '進路説明会')
    }
    finally {
      db.$client.close()
    }
  })

  it('enableForeignKeys 併用時、不正な authorId 挿入と紐づくユーザー削除（ON DELETE RESTRICT）が拒否される', async () => {
    const db = await createTestDb({ enableForeignKeys: false })
    try {
      // 明示的に OFF にした状態から enableForeignKeys が ON へ切り替えることを検証
      await db.run(sql`PRAGMA foreign_keys = OFF`)
      const pragmaBefore = await db.$client.execute('PRAGMA foreign_keys')
      assert.equal(pragmaBefore.rows[0]?.foreign_keys, 0)

      await enableForeignKeys(db)

      const pragmaAfter = await db.$client.execute('PRAGMA foreign_keys')
      assert.equal(pragmaAfter.rows[0]?.foreign_keys, 1)

      // 存在しない authorId での posts / events 挿入は失敗する
      await assert.rejects(
        () =>
          db.insert(posts).values({
            authorId: 999,
            body: '存在しないユーザーの投稿',
          }),
        isForeignKeyError,
      )

      await assert.rejects(
        () =>
          db.insert(events).values({
            authorId: 999,
            title: '存在しないユーザーの行事',
            eventDate: '2027-01-30',
          }),
        isForeignKeyError,
      )

      // 投稿が紐づくユーザーの削除は ON DELETE RESTRICT で拒否される
      const [postAuthor] = await db
        .insert(users)
        .values({ name: '田中', role: 'student' })
        .returning()
      assert.ok(postAuthor)

      await db.insert(posts).values({
        authorId: postAuthor.id,
        body: '削除保護テスト',
      })

      await assert.rejects(
        () => db.delete(users).where(eq(users.id, postAuthor.id)),
        isForeignKeyError,
      )

      // 行事が紐づくユーザーの削除も ON DELETE RESTRICT で拒否される
      const [eventAuthor] = await db
        .insert(users)
        .values({ name: '佐藤先生', role: 'teacher' })
        .returning()
      assert.ok(eventAuthor)

      await db.insert(events).values({
        authorId: eventAuthor.id,
        title: '削除保護行事',
        eventDate: '2027-02-01',
      })

      await assert.rejects(
        () => db.delete(users).where(eq(users.id, eventAuthor.id)),
        isForeignKeyError,
      )
    }
    finally {
      db.$client.close()
    }
  })
})

describe('server/db/seed', () => {
  it('seedDatabase が冪等に 3 名のデモユーザーを投入し、後続の新規ユーザー追加で自動採番が衝突しない', async () => {
    const db = await createTestDb({ enableForeignKeys: false })
    try {
      const firstRun = await seedDatabase(db)
      assert.equal(firstRun.length, SEED_USERS.length)
      assert.deepEqual(
        firstRun.map(u => ({ id: u.id, name: u.name, role: u.role })),
        [
          { id: 1, name: '佐藤先生', role: 'teacher' },
          { id: 2, name: 'Linh', role: 'student' },
          { id: 3, name: '田中', role: 'student' },
        ],
      )
      for (const row of firstRun) {
        assert.ok(!Number.isNaN(Date.parse(row.createdAt)))
        const validated = userSchema.safeParse(row)
        assert.equal(validated.success, true)
      }

      // 既存ユーザーの name を変更したうえで 2 回目を実行し、
      // onConflictDoNothing により既存レコードが上書きされず件数も 3 件のままであることを検証
      await db
        .update(users)
        .set({ name: '佐藤先生（変更済み）' })
        .where(eq(users.id, 1))

      const secondRun = await seedDatabase(db)
      assert.equal(secondRun.length, 3)
      assert.deepEqual(
        secondRun.map(u => ({ id: u.id, name: u.name, role: u.role })),
        [
          { id: 1, name: '佐藤先生（変更済み）', role: 'teacher' },
          { id: 2, name: 'Linh', role: 'student' },
          { id: 3, name: '田中', role: 'student' },
        ],
      )
      assert.equal(secondRun[0]?.createdAt, firstRun[0]?.createdAt)
      assert.equal(secondRun[1]?.createdAt, firstRun[1]?.createdAt)
      assert.equal(secondRun[2]?.createdAt, firstRun[2]?.createdAt)

      // シード後に ID 無指定で新規ユーザーを追加した際に id >= 4 で衝突しない
      const [newUser] = await db
        .insert(users)
        .values({ name: '鈴木', role: 'student' })
        .returning()
      assert.ok(newUser)
      assert.ok(newUser.id >= 4, `Expected auto-increment id >= 4, got ${newUser.id}`)
      assert.equal(newUser.name, '鈴木')
      assert.equal(newUser.role, 'student')
    }
    finally {
      db.$client.close()
    }
  })
})

describe('server/db/seed 行事のサンプル', () => {
  it('seedDatabase 単体では行事は入らない', async () => {
    const db = await createTestDb()
    try {
      await seedDatabase(db)
      assert.equal((await db.select().from(events)).length, 0)
    }
    finally {
      db.$client.close()
    }
  })

  it('空の DB に seed すると利用者 3 人と行事 SEED_EVENTS.length 件が入り、2 回実行しても増えない', async () => {
    const db = await createTestDb()
    try {
      await seedDatabase(db)
      const first = await seedEvents(db)
      assert.deepEqual(first, { inserted: SEED_EVENTS.length, total: SEED_EVENTS.length })
      assert.equal((await db.select().from(users)).length, SEED_USERS.length)
      assert.equal((await db.select().from(events)).length, SEED_EVENTS.length)

      await seedDatabase(db)
      const second = await seedEvents(db)
      assert.deepEqual(second, { inserted: 0, total: SEED_EVENTS.length })
      assert.equal((await db.select().from(users)).length, SEED_USERS.length)
      assert.equal((await db.select().from(events)).length, SEED_EVENTS.length)
    }
    finally {
      db.$client.close()
    }
  })

  it('行事が既に 1 件ある DB ではサンプルを足さない', async () => {
    const db = await createTestDb()
    try {
      await seedDatabase(db)
      await db.insert(events).values({ authorId: 1, title: '既存の行事', eventDate: '2027-01-01' })
      const result = await seedEvents(db)
      assert.deepEqual(result, { inserted: 0, total: 1 })
      const rows = await db.select().from(events)
      assert.equal(rows.length, 1)
      assert.equal(rows[0]?.title, '既存の行事')
    }
    finally {
      db.$client.close()
    }
  })

  it('サンプルの全件が作成リクエストのスキーマを通り、時刻の 3 通りと説明の複数行を含む', () => {
    for (const event of SEED_EVENTS) {
      const parsed = createEventRequestSchema.safeParse(event)
      assert.equal(parsed.success, true, `${event.title}: ${JSON.stringify(parsed.error?.issues)}`)
    }
    const hasTime = (e: (typeof SEED_EVENTS)[number]) => ({ s: Boolean(e.startTime), e: Boolean(e.endTime) })
    assert.ok(SEED_EVENTS.some(e => !hasTime(e).s && !hasTime(e).e), '時刻なし')
    assert.ok(SEED_EVENTS.some(e => hasTime(e).s && !hasTime(e).e), '開始のみ')
    assert.ok(SEED_EVENTS.some(e => hasTime(e).s && hasTime(e).e), '開始と終了')
    assert.ok(SEED_EVENTS.every(e => hasTime(e).s || !hasTime(e).e), '終了のみは無い')
    assert.ok(SEED_EVENTS.some(e => (e.description ?? '').split('\n').length >= 2), '複数行の説明')
  })

  it('サンプルの作成者は全員 teacher', async () => {
    const db = await createTestDb()
    try {
      await seedDatabase(db)
      await seedEvents(db)
      const rows = await db
        .select({ role: users.role })
        .from(events)
        .innerJoin(users, eq(events.authorId, users.id))
      assert.equal(rows.length, SEED_EVENTS.length)
      assert.ok(rows.every(r => r.role === 'teacher'))
    }
    finally {
      db.$client.close()
    }
  })
})
