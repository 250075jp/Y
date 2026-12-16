import assert from 'node:assert/strict'
import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import { describe, it } from 'node:test'
import { sql } from 'drizzle-orm'
import { generateSQLiteDrizzleJson, generateSQLiteMigration } from 'drizzle-kit/api'
import { createEvent as createH3Event } from 'h3'
import { createPostRequestSchema, MAX_POST_BODY_LENGTH, postListResponseSchema } from '#shared/schemas/post'
import postDeleteHandler from '../server/api/posts/[id].delete'
import postsGetHandler from '../server/api/posts/index.get'
import postsPostHandler from '../server/api/posts/index.post'
import { type AppDatabase, createDb, enableForeignKeys, useDb } from '../server/db'
import * as schema from '../server/db/schema'
import { seedDatabase } from '../server/db/seed'
import { createPostRepository } from '../server/repositories/postRepository'
import { createUserRepository } from '../server/repositories/userRepository'
import { createPost, deletePost, listPosts } from '../server/services/postService'

async function applySchema(db: AppDatabase) {
  const prev = await generateSQLiteDrizzleJson({})
  const cur = await generateSQLiteDrizzleJson(schema, prev.id)
  for (const statement of await generateSQLiteMigration(prev, cur)) {
    await db.run(sql.raw(statement))
  }
  await enableForeignKeys(db)
  await seedDatabase(db)
}

async function setup() {
  const db = createDb('file::memory:')
  await applySchema(db)

  const users = await createUserRepository(db).findAll()
  const [student, otherStudent] = users.filter(u => u.role === 'student')
  return {
    repository: createPostRepository(db),
    teacher: users.find(u => u.role === 'teacher')!,
    student: student!,
    otherStudent: otherStudent!,
  }
}

function mockEvent(method: string, options: { cookie?: string, body?: string, id?: string } = {}) {
  const req = new IncomingMessage(new Socket())
  req.method = method
  req.url = '/api/posts'
  req.headers = options.cookie ? { cookie: options.cookie } : {}
  if (options.body !== undefined) {
    req.headers['content-type'] = 'application/json'
    req.headers['content-length'] = String(Buffer.byteLength(options.body))
    req.push(options.body)
  }
  req.push(null)

  const event = createH3Event(req, new ServerResponse(req))
  if (options.id !== undefined) {
    event.context.params = { id: options.id }
  }
  return event
}

describe('createPostRequestSchema', () => {
  it('前後の空白と改行コードをそろえ、isImportant の既定は false', () => {
    assert.deepEqual(createPostRequestSchema.parse({ body: '  a\r\nb  ' }), {
      body: 'a\nb',
      isImportant: false,
    })
  })

  it('空白だけ・上限超過は弾く', () => {
    assert.equal(createPostRequestSchema.safeParse({ body: '   ' }).success, false)
    assert.equal(
      createPostRequestSchema.safeParse({ body: 'a'.repeat(MAX_POST_BODY_LENGTH + 1) }).success,
      false,
    )
  })
})

describe('postService', () => {
  it('投稿者の名前と役割を付けて、新しい順に返す', async () => {
    const { repository, teacher, student } = await setup()
    await createPost(student, { body: '1件目', isImportant: false }, { repository })
    await createPost(teacher, { body: '2件目', isImportant: true }, { repository })

    const list = postListResponseSchema.parse(await listPosts({ repository }))
    assert.deepEqual(
      list.items.map(p => [p.body, p.authorName, p.authorRole, p.isImportant]),
      [
        ['2件目', teacher.name, 'teacher', true],
        ['1件目', student.name, 'student', false],
      ],
    )
  })

  it('生徒は重要なお知らせを作れず、保存もされない', async () => {
    const { repository, student } = await setup()
    await assert.rejects(
      createPost(student, { body: '重要', isImportant: true }, { repository }),
      { statusCode: 403 },
    )
    assert.deepEqual(await listPosts({ repository }), { items: [] })
  })

  it('作成した投稿を読み直せないときは 500', async () => {
    const { repository, student } = await setup()
    await assert.rejects(
      createPost(student, { body: 'a', isImportant: false }, { repository: { ...repository, findById: async () => null } }),
      { statusCode: 500 },
    )
  })

  it('本人は自分の投稿を、先生は誰の投稿でも削除できる', async () => {
    const { repository, teacher, student } = await setup()
    const own = await createPost(student, { body: '自分で消す', isImportant: false }, { repository })
    const other = await createPost(student, { body: '先生が消す', isImportant: false }, { repository })

    assert.deepEqual(await deletePost(student, own.id, { repository }), { deletedId: own.id })
    assert.deepEqual(await deletePost(teacher, other.id, { repository }), { deletedId: other.id })
    assert.deepEqual(await listPosts({ repository }), { items: [] })
  })

  it('他の生徒の投稿は削除できず、残る。存在しない投稿は 404', async () => {
    const { repository, student, otherStudent } = await setup()
    const post = await createPost(student, { body: '残る', isImportant: false }, { repository })

    await assert.rejects(deletePost(otherStudent, post.id, { repository }), { statusCode: 403 })
    assert.equal((await listPosts({ repository })).items.length, 1)
    await assert.rejects(deletePost(student, post.id + 1, { repository }), { statusCode: 404 })
  })
})

describe('投稿 API のハンドラー', () => {
  it('未選択は 401、入力の誤りは 400', async () => {
    const globals = globalThis as Record<string, unknown>
    globals.useRuntimeConfig = () => ({ databaseUrl: 'file::memory:' })
    const db = useDb()
    try {
      await applySchema(db)

      const unauthorized = { statusCode: 401 }
      await assert.rejects(async () => postsGetHandler(mockEvent('GET')), unauthorized)
      await assert.rejects(async () => postsPostHandler(mockEvent('POST', { body: '{"body":"a"}' })), unauthorized)
      await assert.rejects(async () => postDeleteHandler(mockEvent('DELETE', { id: '1' })), unauthorized)

      const cookie = 'demo_user_id=2'
      const invalid = { statusCode: 400 }
      await assert.rejects(async () => postsPostHandler(mockEvent('POST', { cookie, body: '{"body":"   "}' })), invalid)
      await assert.rejects(async () => postsPostHandler(mockEvent('POST', { cookie, body: '{invalid' })), invalid)
      await assert.rejects(async () => postDeleteHandler(mockEvent('DELETE', { cookie, id: 'abc' })), invalid)
      assert.deepEqual(await listPosts(), { items: [] })
    }
    finally {
      db.$client.close()
      delete globals.useRuntimeConfig
    }
  })
})
