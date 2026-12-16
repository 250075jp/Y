import { asc } from 'drizzle-orm'
import type { UserRole } from '#shared/schemas/user'
import { type AppDatabase, enableForeignKeys } from './index'
import { type UserRow, users } from './schema'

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
