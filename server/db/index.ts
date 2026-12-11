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
 * SQLite の外部キー制約を有効化する。
 * SQLite は接続ごとに既定で OFF の場合があるため、制約を効かせたい接続で明示的に呼び出す。
 */
export async function enableForeignKeys(db: AppDatabase): Promise<void> {
  await db.run(sql`PRAGMA foreign_keys = ON`)
}
