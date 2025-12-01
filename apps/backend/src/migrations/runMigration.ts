/**
 * Run a single migration file
 */

// Load .env file
if (process.env.NODE_ENV !== 'production') {
  try {
    const { config } = await import('dotenv');
    config({ path: '.env' });
  } catch {
    // dotenv not available, skip
  }
}

import { neon } from '@neondatabase/serverless';
import { readFileSync } from 'fs';
import { join } from 'path';

const migrationFile = process.argv[2] || 'add_sku_pricing_table.sql';

async function runMigration() {
  const databaseUrl = process.env.NEON_DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('NEON_DATABASE_URL environment variable is required');
  }

  const sql = neon(databaseUrl);
  const migrationPath = join(process.cwd(), 'src', 'migrations', migrationFile);
  const migrationSQL = readFileSync(migrationPath, 'utf-8');

  console.log(`Running migration: ${migrationFile}`);
  
  // Simple approach: split on semicolons, but keep function bodies together
  // Remove comments first
  let cleanSQL = migrationSQL
    .split('\n')
    .filter(line => {
      const trimmed = line.trim();
      return !trimmed.startsWith('--') || trimmed.startsWith('-- Migration:');
    })
    .join('\n');
  
  // Extract functions first (they contain semicolons)
  const functionRegex = /(CREATE\s+(OR\s+REPLACE\s+)?FUNCTION[\s\S]*?\$\$[\s\S]*?\$\$\s+LANGUAGE[^;]+;)/gi;
  const functions: string[] = [];
  cleanSQL = cleanSQL.replace(functionRegex, (match) => {
    functions.push(match.trim());
    return `-- FUNCTION_PLACEHOLDER_${functions.length - 1}`;
  });
  
  // Now split remaining statements by semicolon
  const statements: string[] = [];
  const parts = cleanSQL.split(';');
  
  for (let i = 0; i < parts.length; i++) {
    let part = parts[i].trim();
    
    // Replace function placeholders
    const placeholderMatch = part.match(/-- FUNCTION_PLACEHOLDER_(\d+)/);
    if (placeholderMatch) {
      const funcIndex = parseInt(placeholderMatch[1]);
      part = functions[funcIndex];
    }
    
    if (part && part.length > 5 && !part.startsWith('--')) {
      statements.push(part + ';');
    }
  }
  
  // Execute each statement
  for (let i = 0; i < statements.length; i++) {
    const statement = statements[i];
    if (!statement || statement.length < 10) continue;
    
    try {
      await sql(statement);
      console.log(`✓ Executed statement ${i + 1}/${statements.length}`);
    } catch (error) {
      // Ignore "already exists" errors
      if (error instanceof Error) {
        const err = error as any;
        if (err.message?.includes('already exists') || 
            err.message?.includes('duplicate key') ||
            err.code === '42P07' || // relation already exists
            err.code === '42710') {  // duplicate object
          console.log(`⚠ Statement ${i + 1} already applied (skipping)`);
          continue;
        }
      }
      console.error(`✗ Failed on statement ${i + 1}:`, statement.substring(0, 150));
      throw error;
    }
  }
  
  console.log('✓ Migration completed successfully');

  console.log('Migration completed successfully');
}

runMigration()
  .then(() => process.exit(0))
  .catch(error => {
    console.error('Migration failed:', error);
    process.exit(1);
  });

