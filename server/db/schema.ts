import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'
// drizzle-kit は .nuxt/ 配下に定義された #shared/* エイリアスを解決できないため、
// スキーマ定義ファイルから shared/ を参照する場合は拡張子なしの相対パスを使用する。
import { USER_ROLES } from '../../shared/schemas/user'

export const users = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  role: text('role', { enum: USER_ROLES }).notNull(),
  createdAt: text('created_at')
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
})

export const posts = sqliteTable(
  'posts',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    authorId: integer('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    body: text('body').notNull(),
    isImportant: integer('is_important', { mode: 'boolean' })
      .notNull()
      .default(false),
    createdAt: text('created_at')
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
  },
  table => [
    index('posts_created_at_idx').on(table.createdAt),
    index('posts_author_id_idx').on(table.authorId),
  ],
)

export const events = sqliteTable(
  'events',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    authorId: integer('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    title: text('title').notNull(),
    eventDate: text('event_date').notNull(),
    startTime: text('start_time'),
    endTime: text('end_time'),
    location: text('location'),
    // 持ち物・詳しい内容を 1 列に統合（任意入力）
    description: text('description'),
    createdAt: text('created_at')
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
  },
  table => [
    index('events_event_date_idx').on(table.eventDate, table.startTime),
    index('events_author_id_idx').on(table.authorId),
  ],
)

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

export type UserRow = typeof users.$inferSelect
export type NewUserRow = typeof users.$inferInsert
export type PostRow = typeof posts.$inferSelect
export type NewPostRow = typeof posts.$inferInsert
export type EventRow = typeof events.$inferSelect
export type NewEventRow = typeof events.$inferInsert
export type TranslationCacheRow = typeof translationCaches.$inferSelect
export type NewTranslationCacheRow = typeof translationCaches.$inferInsert
