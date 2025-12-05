/**
 * Migration Runner: Payment Processing Fees and Monthly Operational Costs
 * 
 * This script runs the migrations to add:
 * 1. payment_processing_fee column to orders table
 * 2. monthly_operational_costs table
 * 
 * Usage: npx tsx src/migrations/run-payment-fees-migrations.ts
 */

import 'dotenv/config';
import { neon } from '@neondatabase/serverless';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const DATABASE_URL = process.env.NEON_DATABASE_URL;

if (!DATABASE_URL) {
  console.error('❌ NEON_DATABASE_URL environment variable is required');
  process.exit(1);
}

const sql = neon(DATABASE_URL);

/**
 * Split SQL file into individual statements and execute them
 */
async function executeSqlFile(filePath: string, description: string): Promise<void> {
  console.log(`📝 ${description}...`);
  
  const sqlContent = readFileSync(filePath, 'utf-8');
  
  // Split by semicolon, but preserve comments and handle multi-line statements
  const statements = sqlContent
    .split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0 && !s.startsWith('--'));
  
  for (const statement of statements) {
    if (statement.trim()) {
      try {
        await sql(statement);
      } catch (error: any) {
        // Ignore "already exists" errors for IF NOT EXISTS statements
        if (error?.code === '42P07' || error?.code === '42710') {
          console.log(`   ⚠️  ${error.message.split('\n')[0]}`);
        } else {
          throw error;
        }
      }
    }
  }
  
  console.log(`✅ ${description} completed\n`);
}

async function runMigrations() {
  console.log('🚀 Starting payment processing fees and monthly operational costs migrations...\n');
  
  try {
    // Run payment processing fee migration
    const paymentFeePath = join(__dirname, 'add_payment_processing_fee.sql');
    await executeSqlFile(paymentFeePath, 'Running payment processing fee migration');
    
    // Run monthly operational costs migration
    const monthlyCostsPath = join(__dirname, 'add_monthly_operational_costs.sql');
    await executeSqlFile(monthlyCostsPath, 'Running monthly operational costs migration');
    
    console.log('🎉 All migrations completed successfully!');
  } catch (error) {
    console.error('❌ Migration failed:', error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

runMigrations();

