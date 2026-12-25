import { sql } from 'drizzle-orm'
import { db } from './index'

// The videos table is new; the app-owned database may not have it yet.
// Creating it idempotently on first use keeps deployments without a separate
// migration step working. Mirrors the definition in lib/db/schema.ts.
let ensured: Promise<void> | null = null

export function ensureVideosTable() {
  ensured ??= (async () => {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS videos (
        id text PRIMARY KEY,
        user_id text NOT NULL,
        prompt text NOT NULL,
        billing_source text NOT NULL DEFAULT 'free',
        duration_seconds integer NOT NULL DEFAULT 4,
        created_at timestamp with time zone NOT NULL DEFAULT now()
      )
    `)
    await db.execute(
      sql`CREATE INDEX IF NOT EXISTS videos_user_created_idx ON videos (user_id, created_at)`,
    )
    await db.execute(
      sql`ALTER TABLE videos ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'rendering'`,
    )
    await db.execute(sql`ALTER TABLE videos ADD COLUMN IF NOT EXISTS file_data text`)
    await db.execute(
      sql`ALTER TABLE videos ADD COLUMN IF NOT EXISTS style text NOT NULL DEFAULT 'cinematic'`,
    )
  })().catch((error) => {
    ensured = null
    throw error
  })
  return ensured
}
