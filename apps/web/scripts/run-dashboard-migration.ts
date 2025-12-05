/**
 * Run Dashboard Requirements Migration
 * Executes the setup_dashboard_requirements.sql migration using web app database connection
 */

import { config } from 'dotenv';
import { readFileSync } from 'fs';
import { join } from 'path';
import { ensureDatabaseConnection, query } from '../lib/db';

// Load environment variables from multiple possible locations
config({ path: join(process.cwd(), '.env.local') });
config({ path: join(process.cwd(), '.env') });
config({ path: join(process.cwd(), '..', '.env.local') });
config({ path: join(process.cwd(), '..', '.env') });

async function runMigration() {
  console.log('='.repeat(60));
  console.log('Running Dashboard Requirements Migration');
  console.log('='.repeat(60));
  console.log('');

  try {
    // Ensure database connection
    await ensureDatabaseConnection();
    console.log('✓ Database connection established');
    console.log('');

    // Execute migrations step by step (Neon doesn't support multi-statement)
    
    // 1. Add payment_processing_fee column
    console.log('1. Adding payment_processing_fee column...');
    try {
      await query(`
        DO $$ 
        BEGIN
          IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_name = 'orders' AND column_name = 'payment_processing_fee'
          ) THEN
            ALTER TABLE orders ADD COLUMN payment_processing_fee NUMERIC(12,2) DEFAULT 0;
            CREATE INDEX IF NOT EXISTS idx_orders_payment_processing_fee 
            ON orders(payment_processing_fee) WHERE payment_processing_fee > 0;
          END IF;
        END $$;
      `);
      console.log('  ✓ payment_processing_fee column added');
    } catch (error: any) {
      if (!error?.message?.includes('NOTICE')) throw error;
      console.log('  ✓ payment_processing_fee column (already exists or notice)');
    }

    // 2. Add return_cost column
    console.log('2. Adding return_cost column...');
    try {
      await query(`
        DO $$ 
        BEGIN
          IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_name = 'orders' AND column_name = 'return_cost'
          ) THEN
            ALTER TABLE orders ADD COLUMN return_cost NUMERIC(12,2);
            CREATE INDEX IF NOT EXISTS idx_orders_return_cost 
            ON orders(return_cost) WHERE return_cost IS NOT NULL;
          END IF;
        END $$;
      `);
      console.log('  ✓ return_cost column added');
    } catch (error: any) {
      if (!error?.message?.includes('NOTICE')) throw error;
      console.log('  ✓ return_cost column (already exists or notice)');
    }

    // 3. Create monthly_operational_costs table
    console.log('3. Creating monthly_operational_costs table...');
    try {
      await query(`
        CREATE TABLE IF NOT EXISTS monthly_operational_costs (
          id BIGSERIAL PRIMARY KEY,
          uuid UUID NOT NULL DEFAULT uuid_generate_v4(),
          store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
          month DATE NOT NULL,
          cost_type TEXT NOT NULL,
          amount NUMERIC(12,2) NOT NULL,
          description TEXT,
          metadata JSONB,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE (store_id, month, cost_type),
          UNIQUE (uuid)
        );
      `);
      console.log('  ✓ Table created');
      
      // Create indexes separately
      await query(`CREATE INDEX IF NOT EXISTS idx_monthly_operational_costs_store ON monthly_operational_costs(store_id);`);
      await query(`CREATE INDEX IF NOT EXISTS idx_monthly_operational_costs_month ON monthly_operational_costs(month);`);
      await query(`CREATE INDEX IF NOT EXISTS idx_monthly_operational_costs_type ON monthly_operational_costs(cost_type);`);
      await query(`CREATE INDEX IF NOT EXISTS idx_monthly_operational_costs_store_month ON monthly_operational_costs(store_id, month DESC);`);
      console.log('  ✓ Indexes created');
    } catch (error: any) {
      if (!error?.message?.includes('already exists')) throw error;
      console.log('  ✓ Table already exists');
    }

    // 4. Create get_lowest_cogs_from_history function
    console.log('4. Creating get_lowest_cogs_from_history function...');
    try {
      await query(`
        CREATE OR REPLACE FUNCTION get_lowest_cogs_from_history(
          p_normalized_sku TEXT,
          p_order_date TIMESTAMPTZ
        ) RETURNS NUMERIC(12,2) AS $$
        DECLARE
          v_lowest_price NUMERIC(12,2);
        BEGIN
          SELECT MIN(cost_of_goods)
          INTO v_lowest_price
          FROM sku_price_history
          WHERE normalized_sku = p_normalized_sku
            AND effective_from <= p_order_date
            AND (effective_to IS NULL OR effective_to > p_order_date)
            AND cost_of_goods IS NOT NULL;
          
          RETURN COALESCE(v_lowest_price, 0);
        END;
        $$ LANGUAGE plpgsql STABLE;
      `);
      console.log('  ✓ Function created');
    } catch (error: any) {
      throw error;
    }

    // 5. Add margin columns
    console.log('5. Adding margin columns (platform_fee, net_margin, total_cogs)...');
    try {
      await query(`
        DO $$ 
        BEGIN
          IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_name = 'orders' AND column_name = 'platform_fee'
          ) THEN
            ALTER TABLE orders ADD COLUMN platform_fee NUMERIC(12,2) DEFAULT 0;
            CREATE INDEX IF NOT EXISTS idx_orders_platform_fee 
            ON orders(platform_fee) WHERE platform_fee > 0;
          END IF;
          
          IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_name = 'orders' AND column_name = 'net_margin'
          ) THEN
            ALTER TABLE orders ADD COLUMN net_margin NUMERIC(12,2);
            CREATE INDEX IF NOT EXISTS idx_orders_net_margin 
            ON orders(net_margin) WHERE net_margin IS NOT NULL;
          END IF;
          
          IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_name = 'orders' AND column_name = 'total_cogs'
          ) THEN
            ALTER TABLE orders ADD COLUMN total_cogs NUMERIC(12,2);
          END IF;
        END $$;
      `);
      console.log('  ✓ Margin columns added');
    } catch (error: any) {
      if (!error?.message?.includes('NOTICE')) throw error;
      console.log('  ✓ Margin columns (already exist or notice)');
    }

    console.log('');
    console.log('Verifying migration results...');
    console.log('');

    // Verify columns exist
    const columns = await query<{ column_name: string }>(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'orders' 
        AND column_name IN (
          'payment_processing_fee', 
          'return_cost', 
          'net_margin', 
          'total_cogs', 
          'platform_fee'
        )
      ORDER BY column_name
    `);

    const foundColumns = columns.map(c => c.column_name);
    const requiredColumns = ['payment_processing_fee', 'return_cost', 'net_margin', 'total_cogs', 'platform_fee'];
    const missingColumns = requiredColumns.filter(col => !foundColumns.includes(col));

    if (missingColumns.length === 0) {
      console.log('✓ All required columns exist in orders table');
      foundColumns.forEach(col => console.log(`  - ${col}`));
    } else {
      console.log('⚠ Missing columns:', missingColumns.join(', '));
    }

    // Verify table exists
    const tableExists = await query<{ exists: boolean }>(`
      SELECT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_name = 'monthly_operational_costs'
      ) as exists
    `);

    if (tableExists[0]?.exists) {
      console.log('✓ monthly_operational_costs table exists');
    } else {
      console.log('⚠ monthly_operational_costs table does not exist');
    }

    // Verify function exists
    const functionExists = await query<{ exists: boolean }>(`
      SELECT EXISTS (
        SELECT 1 FROM pg_proc 
        WHERE proname = 'get_lowest_cogs_from_history'
      ) as exists
    `);

    if (functionExists[0]?.exists) {
      console.log('✓ get_lowest_cogs_from_history function exists');
    } else {
      console.log('⚠ get_lowest_cogs_from_history function does not exist');
    }

    console.log('');
    console.log('='.repeat(60));
    console.log('Migration Complete!');
    console.log('='.repeat(60));
    console.log('');
    console.log('The dashboard should now work properly.');
    console.log('Refresh the dashboard page to see the changes.');

  } catch (error) {
    console.error('');
    console.error('❌ Migration failed:');
    console.error(error instanceof Error ? error.message : String(error));
    console.error('');
    
    if (error instanceof Error && error.stack) {
      console.error('Stack trace:');
      console.error(error.stack);
    }
    
    process.exit(1);
  }
}

// Run if executed directly
runMigration()
  .then(() => {
    process.exit(0);
  })
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
