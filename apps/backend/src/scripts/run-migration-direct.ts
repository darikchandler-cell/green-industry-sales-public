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

async function runMigration() {
  console.log('🚀 Running migration directly...\n');

  try {
    // Migration 1: Add return_cost
    console.log('📝 Adding return_cost column...');
    await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS return_cost NUMERIC(12,2)`;
    console.log('  ✅ return_cost column added');
    
    await sql`CREATE INDEX IF NOT EXISTS idx_orders_return_cost ON orders(return_cost) WHERE return_cost IS NOT NULL`;
    console.log('  ✅ Index created');
    
    // Migration 2: Add label_type
    console.log('\n📝 Adding label_type column...');
    await sql`ALTER TABLE order_tracking_numbers ADD COLUMN IF NOT EXISTS label_type TEXT DEFAULT 'outbound'`;
    console.log('  ✅ label_type column added');
    
    await sql`ALTER TABLE order_tracking_numbers ADD CONSTRAINT IF NOT EXISTS check_label_type CHECK (label_type IN ('outbound', 'return'))`;
    console.log('  ✅ Constraint added');
    
    await sql`UPDATE order_tracking_numbers SET label_type = 'outbound' WHERE label_type IS NULL OR label_type = ''`;
    console.log('  ✅ Existing records updated');
    
    await sql`CREATE INDEX IF NOT EXISTS idx_order_tracking_label_type ON order_tracking_numbers(label_type)`;
    console.log('  ✅ Index created');
    
    await sql`CREATE INDEX IF NOT EXISTS idx_order_tracking_order_label_type ON order_tracking_numbers(order_id, label_type)`;
    console.log('  ✅ Composite index created');
    
    console.log('\n✅ All migrations completed successfully!');
    
  } catch (error: any) {
    console.error('❌ Migration failed:', error.message);
    process.exit(1);
  }
}

runMigration()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('❌ Fatal error:', error);
    process.exit(1);
  });

