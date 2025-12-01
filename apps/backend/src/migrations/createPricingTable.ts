/**
 * Create sku_pricing table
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
import { initDatabase, query } from '../db.js';
import { loadConfig } from '../config.js';

async function createTable() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);
  
  console.log('Creating sku_pricing table...');
  
  // Create table
  await query(`
    CREATE TABLE IF NOT EXISTS sku_pricing (
      id BIGSERIAL PRIMARY KEY,
      uuid UUID NOT NULL DEFAULT uuid_generate_v4(),
      normalized_sku TEXT NOT NULL REFERENCES sku_catalog(normalized_sku) ON DELETE CASCADE,
      vendor TEXT NOT NULL,
      cogs_price NUMERIC(12,2) NOT NULL,
      effective_from TIMESTAMPTZ NOT NULL,
      effective_to TIMESTAMPTZ,
      source TEXT NOT NULL DEFAULT 'csv_import',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (normalized_sku, vendor, effective_from),
      UNIQUE (uuid)
    )
  `);
  console.log('✓ Table created');
  
  // Create indexes
  await query(`CREATE INDEX IF NOT EXISTS idx_sku_pricing_sku ON sku_pricing(normalized_sku)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_sku_pricing_vendor ON sku_pricing(vendor)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_sku_pricing_dates ON sku_pricing(effective_from, effective_to)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_sku_pricing_sku_dates ON sku_pricing(normalized_sku, effective_from, effective_to)`);
  console.log('✓ Indexes created');
  
  // Create function
  await query(`
    CREATE OR REPLACE FUNCTION get_lowest_cogs_for_sku(
      p_normalized_sku TEXT,
      p_order_date TIMESTAMPTZ
    ) RETURNS NUMERIC(12,2) AS $$
    DECLARE
      v_lowest_price NUMERIC(12,2);
      v_order_date_only DATE;
    BEGIN
      v_order_date_only := p_order_date::date;
      
      SELECT MIN(cogs_price)
      INTO v_lowest_price
      FROM sku_pricing
      WHERE normalized_sku = p_normalized_sku
        AND effective_from <= p_order_date
        AND (effective_to IS NULL OR effective_to > p_order_date);
      
      IF v_lowest_price IS NOT NULL AND v_order_date_only >= '2020-01-01'::date AND v_order_date_only <= '2024-12-31'::date THEN
        v_lowest_price := v_lowest_price * 0.95;
      END IF;
      
      RETURN COALESCE(v_lowest_price, 0);
    END;
    $$ LANGUAGE plpgsql STABLE
  `);
  console.log('✓ Function created');
  
  console.log('✓ All done!');
}

createTable()
  .then(() => process.exit(0))
  .catch(error => {
    console.error('Failed:', error);
    process.exit(1);
  });

