import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { type Client, createClient } from '@libsql/client'
import { sql } from 'drizzle-orm'
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql'
import * as schema from './schema'

export type AppDatabase = LibSQLDatabase<typeof schema> & { $client: Client }

let dbInstance: AppDatabase | null = null

export function createDb(dbUrl: string): AppDatabase {
  if (
    dbUrl.startsWith('file:')
    && dbUrl !== 'file::memory:'
    && !dbUrl.startsWith('file::memory:?')
  ) {
    const filePath = dbUrl.slice('file:'.length)
    mkdirSync(dirname(filePath), { recursive: true })
  }

  const client = createClient({ url: dbUrl })
  return drizzle(client, { schema })
}

export function useDb(): AppDatabase {
  if (dbInstance) {
    return dbInstance
  }

  const config = useRuntimeConfig()
  const dbUrl = config.databaseUrl || 'file:./data/app.db'

  dbInstance = createDb(dbUrl)
  return dbInstance
}

/**
 * SQLite の外部キー制約を明示的に有効化する。
 * 現行の `@libsql/client` 接続では既定で `PRAGMA foreign_keys = ON`（1）になっているが、
 * SQLite 本体では既定で OFF の接続もあるため、環境や将来のドライバ変更に依存せず
 * 確実に外部キー制約を効かせたい箇所から明示的に呼び出すためのヘルパー。
 */
export async function enableForeignKeys(db: AppDatabase): Promise<void> {
  await db.run(sql`PRAGMA foreign_keys = ON`)
}
