import 'dotenv/config';
import { neon } from '@neondatabase/serverless';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function runMigration() {
  const databaseUrl = process.env.NEON_DATABASE_URL;
  
  if (!databaseUrl) {
    console.error('❌ NEON_DATABASE_URL environment variable is required');
    process.exit(1);
  }
  
  const sql = neon(databaseUrl);
  
  console.log('🔄 Running order_tracking_numbers table migration...');
  
  try {
    // Read the migration file
    const migrationPath = path.join(__dirname, 'add_order_tracking_numbers_table.sql');
    const migrationSql = fs.readFileSync(migrationPath, 'utf-8');
    
    // Split by semicolons and execute each statement
    // Filter out comments and empty lines
    const statements = migrationSql
      .split(';')
      .map(s => s.trim())
      .filter(s => {
        // Remove comment lines and empty strings
        const lines = s.split('\n').map(l => l.trim());
        const nonCommentLines = lines.filter(l => l.length > 0 && !l.startsWith('--'));
        return nonCommentLines.length > 0;
      })
      .map(s => {
        // Remove inline comments
        return s.split('\n')
          .map(l => {
            const commentIndex = l.indexOf('--');
            return commentIndex >= 0 ? l.substring(0, commentIndex).trim() : l.trim();
          })
          .filter(l => l.length > 0)
          .join(' ');
      });
    
    for (const statement of statements) {
      if (!statement || statement.length === 0) continue;
      
      try {
        await sql(statement);
        console.log('✅ Executed statement');
      } catch (error: any) {
        // Ignore "already exists" errors
        if (error?.message?.includes('already exists') || 
            error?.message?.includes('duplicate') ||
            error?.code === '42P07') { // duplicate_table
          console.log('ℹ️  Statement already applied (skipping)');
        } else {
          console.error('❌ Error executing statement:', statement.substring(0, 100));
          throw error;
        }
      }
    }
    
    console.log('✅ Migration completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  }
}

runMigration();

