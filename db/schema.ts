import { sqliteTable, text, integer, blob } from 'drizzle-orm/sqlite-core'
export const shops = sqliteTable('shops', {
  id: text('id').primaryKey(),
  version: integer('version').notNull(),
  content: text('content').notNull()
})
export const photos = sqliteTable('photos', {
  id: text('id').primaryKey(),
  photo: blob('photo').notNull()
})
