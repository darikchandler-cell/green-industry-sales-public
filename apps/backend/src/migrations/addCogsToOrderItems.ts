/**
 * Add COGS columns to order_items table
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

import { initDatabase, query } from '../db.js';
import { loadConfig } from '../config.js';

async function addCogsColumns() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);
  
  console.log('Adding COGS columns to order_items...');
  
  await query(`
    ALTER TABLE order_items
    ADD COLUMN IF NOT EXISTS cogs_per_unit NUMERIC(12,2),
    ADD COLUMN IF NOT EXISTS line_cogs NUMERIC(12,2),
    ADD COLUMN IF NOT EXISTS line_profit NUMERIC(12,2)
  `);
  console.log('✓ Columns added');
  
  await query(`
    CREATE INDEX IF NOT EXISTS idx_order_items_cogs 
    ON order_items(cogs_per_unit) 
    WHERE cogs_per_unit IS NOT NULL
  `);
  console.log('✓ Index created');
  
  console.log('✓ All done!');
}

addCogsColumns()
  .then(() => process.exit(0))
  .catch(error => {
    console.error('Failed:', error);
    process.exit(1);
  });

