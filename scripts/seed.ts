import { createDb } from '../server/db/index'
import { seedDatabase } from '../server/db/seed'

async function main(): Promise<void> {
  const dbUrl = process.env.NUXT_DATABASE_URL || 'file:./data/app.db'
  const db = createDb(dbUrl)
  try {
    const seededUsers = await seedDatabase(db)
    console.log(
      `[db:seed] 初期データの投入が完了しました（users: ${seededUsers.length}件, url: ${dbUrl}）`,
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
