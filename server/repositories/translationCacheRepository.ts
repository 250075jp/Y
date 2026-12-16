import { and, eq } from 'drizzle-orm'
import type { SupportedLang } from '#shared/schemas/translate'
import { type AppDatabase, useDb } from '../db'
import { translationCaches } from '../db/schema'

export interface FindTranslationCacheParams {
  sourceHash: string
  targetLang: SupportedLang
  model: string
}

export interface SaveTranslationCacheParams {
  sourceHash: string
  targetLang: SupportedLang
  model: string
  translatedText: string
}

export interface TranslationCacheRecord {
  translatedText: string
}

export interface TranslationCacheRepository {
  find(params: FindTranslationCacheParams): Promise<TranslationCacheRecord | null>
  save(params: SaveTranslationCacheParams): Promise<void>
}

export function createTranslationCacheRepository(
  db?: AppDatabase,
): TranslationCacheRepository {
  const getDb = () => db ?? useDb()

  return {
    async find(params) {
      const rows = await getDb()
        .select({
          translatedText: translationCaches.translatedText,
        })
        .from(translationCaches)
        .where(
          and(
            eq(translationCaches.sourceHash, params.sourceHash),
            eq(translationCaches.targetLang, params.targetLang),
            eq(translationCaches.model, params.model),
          ),
        )
        .limit(1)

      return rows[0] ?? null
    },

    async save(params) {
      await getDb()
        .insert(translationCaches)
        .values(params)
        .onConflictDoNothing()
    },
  }
}

export const translationCacheRepository = createTranslationCacheRepository()
