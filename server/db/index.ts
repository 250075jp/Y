import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { createClient } from '@libsql/client'
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql'
import * as schema from './schema'

export type AppDatabase = LibSQLDatabase<typeof schema>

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
