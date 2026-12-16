import { desc, eq } from 'drizzle-orm'
import type { Post } from '#shared/schemas/post'
import { type AppDatabase, useDb } from '../db'
import { type NewPostRow, posts, users } from '../db/schema'

export interface PostRepository {
  findAll(): Promise<Post[]>
  findById(id: number): Promise<Post | null>
  create(values: NewPostRow): Promise<number>
  deleteById(id: number): Promise<boolean>
}

export function createPostRepository(db?: AppDatabase): PostRepository {
  const getDb = () => db ?? useDb()

  const selectPosts = () =>
    getDb()
      .select({
        id: posts.id,
        body: posts.body,
        isImportant: posts.isImportant,
        createdAt: posts.createdAt,
        authorId: posts.authorId,
        authorName: users.name,
        authorRole: users.role,
      })
      .from(posts)
      .innerJoin(users, eq(posts.authorId, users.id))

  return {
    async findAll() {
      return await selectPosts().orderBy(desc(posts.createdAt), desc(posts.id))
    },

    async findById(id) {
      const rows = await selectPosts().where(eq(posts.id, id)).limit(1)
      return rows[0] ?? null
    },

    async create(values) {
      const [row] = await getDb().insert(posts).values(values).returning({ id: posts.id })
      return row!.id
    },

    async deleteById(id) {
      const deleted = await getDb().delete(posts).where(eq(posts.id, id)).returning({ id: posts.id })
      return deleted.length > 0
    },
  }
}

export const postRepository = createPostRepository()
