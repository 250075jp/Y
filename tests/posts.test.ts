import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { sql } from 'drizzle-orm'
import { generateSQLiteDrizzleJson, generateSQLiteMigration } from 'drizzle-kit/api'
import { createPostRequestSchema, MAX_POST_BODY_LENGTH, postListResponseSchema } from '#shared/schemas/post'
import { createDb, enableForeignKeys } from '../server/db'
import * as schema from '../server/db/schema'
import { seedDatabase } from '../server/db/seed'
import { createPostRepository } from '../server/repositories/postRepository'
import { createUserRepository } from '../server/repositories/userRepository'
import { createPost, deletePost, listPosts } from '../server/services/postService'

async function setup() {
  const db = createDb('file::memory:')
  const prev = await generateSQLiteDrizzleJson({})
  const cur = await generateSQLiteDrizzleJson(schema, prev.id)
  for (const statement of await generateSQLiteMigration(prev, cur)) {
    await db.run(sql.raw(statement))
  }
  await enableForeignKeys(db)
  await seedDatabase(db)

  const users = await createUserRepository(db).findAll()
  const [student, otherStudent] = users.filter(u => u.role === 'student')
  return {
    repository: createPostRepository(db),
    teacher: users.find(u => u.role === 'teacher')!,
    student: student!,
    otherStudent: otherStudent!,
  }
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
