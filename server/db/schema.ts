import { integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'

export const translationCaches = sqliteTable(
  'translation_caches',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    sourceHash: text('source_hash').notNull(),
    targetLang: text('target_lang').notNull(),
    model: text('model').notNull(),
    translatedText: text('translated_text').notNull(),
    createdAt: text('created_at')
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
  },
  table => [
    uniqueIndex('translation_caches_source_hash_target_lang_model_idx').on(
      table.sourceHash,
      table.targetLang,
      table.model,
    ),
  ],
)
