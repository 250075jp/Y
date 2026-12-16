import { asc, eq } from 'drizzle-orm'
import type { User } from '#shared/schemas/user'
import { type AppDatabase, useDb } from '../db'
import { users } from '../db/schema'

export interface UserRepository {
  findAll(): Promise<User[]>
  findById(id: number): Promise<User | null>
}

export function createUserRepository(db?: AppDatabase): UserRepository {
  const getDb = () => db ?? useDb()

  return {
    async findAll() {
      return await getDb()
        .select({
          id: users.id,
          name: users.name,
          role: users.role,
          createdAt: users.createdAt,
        })
        .from(users)
        .orderBy(asc(users.id))
    },

    async findById(id) {
      const rows = await getDb()
        .select({
          id: users.id,
          name: users.name,
          role: users.role,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(eq(users.id, id))
        .limit(1)

      return rows[0] ?? null
    },
  }
}

export const userRepository = createUserRepository()
