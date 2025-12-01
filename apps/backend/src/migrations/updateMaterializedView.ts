/**
 * Update sku_sales_daily materialized view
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

async function updateView() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);
  
  console.log('Dropping old materialized view...');
  await query('DROP MATERIALIZED VIEW IF EXISTS sku_sales_daily');
  
  console.log('Creating new materialized view...');
  await query(`
    CREATE MATERIALIZED VIEW sku_sales_daily AS
    SELECT
      date_trunc('day', o.placed_at)::date AS day,
      oi.normalized_sku,
      SUM(oi.quantity) AS units_sold,
      SUM(oi.line_total) AS revenue,
      SUM(
        COALESCE(
          get_lowest_cogs_for_sku(oi.normalized_sku, o.placed_at),
          0
        ) * oi.quantity
      ) AS cogs,
      SUM(oi.line_total) -
      SUM(
        COALESCE(
          get_lowest_cogs_for_sku(oi.normalized_sku, o.placed_at),
          0
        ) * oi.quantity
      ) AS gross_profit
    FROM orders o
    JOIN order_items oi ON oi.order_id = o.id
    GROUP BY day, oi.normalized_sku
  `);
  
  console.log('Creating indexes...');
  await query('CREATE UNIQUE INDEX idx_sku_sales_daily_unique ON sku_sales_daily(day, normalized_sku)');
  await query('CREATE INDEX idx_sku_sales_daily_day ON sku_sales_daily(day)');
  await query('CREATE INDEX idx_sku_sales_daily_sku ON sku_sales_daily(normalized_sku)');
  
  console.log('✓ Materialized view updated successfully');
}

updateView()
  .then(() => process.exit(0))
  .catch(error => {
    console.error('Failed:', error);
    process.exit(1);
  });

