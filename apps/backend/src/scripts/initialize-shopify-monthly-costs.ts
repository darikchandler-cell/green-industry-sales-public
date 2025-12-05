/**
 * Initialize Shopify Monthly Operational Costs
 * 
 * Creates monthly operational cost entries ($30/month) for Shopify stores
 * based on the months where orders exist
 */

import 'dotenv/config';
import { initDatabase, query } from '../db.js';
import { loadDbOnlyConfig } from '../utils/dbOnlyConfig.js';
import { logger } from '../utils/logger.js';
import { upsertMonthlyCost } from '../db/operationalCosts.js';

const log = logger.child({ operation: 'initialize_shopify_monthly_costs' });

const SHOPIFY_MONTHLY_COST = 30.00; // $30/month

async function initializeShopifyMonthlyCosts(): Promise<{
  monthsProcessed: number;
  costsCreated: number;
  errors: string[];
}> {
  const config = loadDbOnlyConfig();
  initDatabase(config.databaseUrl);

  const errors: string[] = [];
  let monthsProcessed = 0;
  let costsCreated = 0;

  try {
    log.info('Finding Shopify stores and months with orders...');

    // Get all unique (store_id, month) combinations for Shopify stores with orders
    const monthsWithOrders = await query<{
      store_id: number;
      store_code: string;
      store_name: string;
      month: Date;
    }>(
      `SELECT DISTINCT
        s.id as store_id,
        s.code as store_code,
        s.name as store_name,
        DATE_TRUNC('month', o.placed_at)::date as month
      FROM orders o
      JOIN stores s ON s.id = o.store_id
      WHERE s.platform = 'shopify'
        AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')
      ORDER BY s.id, month DESC`
    );

    log.info(`Found ${monthsWithOrders.length} store-month combinations`);

    // Check which months already have costs
    const existingCosts = await query<{
      store_id: number;
      month: Date;
    }>(
      `SELECT store_id, month
       FROM monthly_operational_costs
       WHERE cost_type = 'shopify_subscription'`
    );

    const existingSet = new Set(
      existingCosts.map(c => `${c.store_id}-${c.month.toISOString().substring(0, 7)}`)
    );

    // Create monthly costs for each store-month combination
    for (const row of monthsWithOrders) {
      try {
        const monthKey = `${row.store_id}-${row.month.toISOString().substring(0, 7)}`;
        
        if (existingSet.has(monthKey)) {
          log.debug(`Cost already exists for ${row.store_code} - ${row.month.toISOString().substring(0, 7)}`);
          monthsProcessed++;
          continue;
        }

        // Ensure month is first day of month
        const monthDate = new Date(row.month);
        monthDate.setDate(1);
        monthDate.setHours(0, 0, 0, 0);

        await upsertMonthlyCost({
          storeId: row.store_id,
          month: monthDate,
          costType: 'shopify_subscription',
          amount: SHOPIFY_MONTHLY_COST,
          description: `Shopify subscription fee for ${row.store_name}`,
        });

        costsCreated++;
        monthsProcessed++;

        log.info(`Created monthly cost for ${row.store_code} - ${monthDate.toISOString().substring(0, 7)}`);
      } catch (error) {
        const errorMsg = `Failed to create cost for ${row.store_code} - ${row.month.toISOString().substring(0, 7)}: ${error instanceof Error ? error.message : 'Unknown error'}`;
        log.error(errorMsg, error as Error);
        errors.push(errorMsg);
        monthsProcessed++;
      }
    }

    log.info('Shopify monthly costs initialization completed', {
      monthsProcessed,
      costsCreated,
      errors: errors.length,
    });

    return { monthsProcessed, costsCreated, errors };
  } catch (error) {
    log.error('Shopify monthly costs initialization failed', error as Error);
    throw error;
  }
}

async function main(): Promise<void> {
  try {
    log.info('Starting Shopify monthly costs initialization');

    const result = await initializeShopifyMonthlyCosts();

    console.log('\n✅ Initialization Complete!');
    console.log(`   Months processed: ${result.monthsProcessed}`);
    console.log(`   Costs created: ${result.costsCreated}`);
    console.log(`   Errors: ${result.errors.length}`);
    if (result.errors.length > 0) {
      console.log('\n   Errors:');
      result.errors.slice(0, 10).forEach(err => console.log(`     - ${err}`));
      if (result.errors.length > 10) {
        console.log(`     ... and ${result.errors.length - 10} more errors`);
      }
    }

    process.exit(0);
  } catch (error) {
    log.error('Shopify monthly costs initialization failed', error as Error);
    console.error('\n❌ Initialization failed:', error instanceof Error ? error.message : 'Unknown error');
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('initialize-shopify-monthly-costs.ts')) {
  main().catch(console.error);
}

export { initializeShopifyMonthlyCosts };

