import { createDb } from '../server/db/index'
import { seedDatabase, seedEvents } from '../server/db/seed'

async function main(): Promise<void> {
  const dbUrl = process.env.NUXT_DATABASE_URL || 'file:./data/app.db'
  const db = createDb(dbUrl)
  try {
    const seededUsers = await seedDatabase(db)
    const seededEvents = await seedEvents(db)
    const eventsNote = seededEvents.inserted > 0
      ? `行事のサンプルを${seededEvents.inserted}件入れました`
      : `行事は既に${seededEvents.total}件あるため入れませんでした`
    console.log(
      `[db:seed] 初期データの投入が完了しました（users: ${seededUsers.length}件, events: ${eventsNote}, url: ${dbUrl}）`,
    )
  }
  finally {
    db.$client.close()
  }
}

main().catch((err) => {
  console.error('[db:seed] 初期データの投入に失敗しました:', err)
  process.exitCode = 1
})
