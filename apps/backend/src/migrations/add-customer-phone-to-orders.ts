/**
 * Migration: Add customer_phone column to orders table
 */

import { config } from 'dotenv';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// Load .env file
if (process.env.NODE_ENV !== 'production') {
  try {
    config({ path: '.env' });
  } catch {
    // dotenv not available, skip
  }
}

import { initDatabase, query } from '../db.js';
import { loadConfig } from '../config.js';

async function runMigration() {
  try {
    const config = loadConfig();
    initDatabase(config.databaseUrl);
    
    console.log('Running migration: add_customer_phone_to_orders');
    
    // Add column if it doesn't exist
    await query(`
      ALTER TABLE orders 
      ADD COLUMN IF NOT EXISTS customer_phone TEXT;
    `);
    
    // Create index if it doesn't exist
    await query(`
      CREATE INDEX IF NOT EXISTS idx_orders_customer_phone ON orders(customer_phone);
    `);
    
    console.log('✅ Migration completed successfully');
    process.exit(0);
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  }
}

runMigration();

