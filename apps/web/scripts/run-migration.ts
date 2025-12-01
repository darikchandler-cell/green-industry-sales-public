/**
 * Script to run database migration
 * Run: NEON_DATABASE_URL=your-url npx tsx scripts/run-migration.ts
 */

import { initDatabase, query } from '../lib/db';

async function main() {
  const dbUrl = process.env.NEON_DATABASE_URL;
  if (!dbUrl) {
    console.error('❌ NEON_DATABASE_URL environment variable is required');
    process.exit(1);
  }
  initDatabase(dbUrl);

  const migrations = [
    `CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      uuid UUID NOT NULL DEFAULT uuid_generate_v4(),
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      name TEXT,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_login_at TIMESTAMPTZ,
      UNIQUE (uuid),
      UNIQUE (email)
    )`,
    `CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)`,
    `CREATE INDEX IF NOT EXISTS idx_users_active ON users(is_active)`,
  ];

  try {
    for (const sql of migrations) {
      await query(sql);
    }
    console.log('✅ Migration completed successfully!');
    console.log('   Users table created');
  } catch (error) {
    console.error('❌ Error running migration:', error);
    process.exit(1);
  }
}

main();

