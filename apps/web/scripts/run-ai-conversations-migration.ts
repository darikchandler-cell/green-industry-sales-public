/**
 * Script to run AI conversations migration
 * Run: NEON_DATABASE_URL=your-url npx tsx scripts/run-ai-conversations-migration.ts
 */

import { readFileSync } from 'fs';
import { join } from 'path';
import { initDatabase, query } from '../lib/db';

async function main() {
  const dbUrl = process.env.NEON_DATABASE_URL;
  if (!dbUrl) {
    console.error('❌ NEON_DATABASE_URL environment variable is required');
    process.exit(1);
  }
  
  initDatabase(dbUrl);

  try {
    // Read the migration file
    const migrationPath = join(process.cwd(), 'scripts', 'migrations', 'create-ai-conversations.sql');
    const migrationSQL = readFileSync(migrationPath, 'utf-8');
    
    // Split by semicolons and execute each statement
    const statements = migrationSQL
      .split(';')
      .map(s => s.trim())
      .filter(s => s.length > 0 && !s.startsWith('--'));
    
    console.log(`📝 Running ${statements.length} migration statements...`);
    
    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i];
      if (statement.trim()) {
        try {
          await query(statement);
          console.log(`   ✅ Statement ${i + 1}/${statements.length} completed`);
        } catch (error) {
          // Some statements might fail if they already exist (like CREATE EXTENSION)
          if (error instanceof Error && error.message.includes('already exists')) {
            console.log(`   ⚠️  Statement ${i + 1} skipped (already exists)`);
          } else {
            throw error;
          }
        }
      }
    }
    
    console.log('✅ Migration completed successfully!');
    console.log('   - ai_conversations table created');
    console.log('   - ai_messages table created');
    console.log('   - Indexes created');
    console.log('   - Triggers created');
  } catch (error) {
    console.error('❌ Error running migration:', error);
    process.exit(1);
  }
}

main();

