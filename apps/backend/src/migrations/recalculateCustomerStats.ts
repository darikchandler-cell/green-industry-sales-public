/**
 * Recalculate Customer Stats
 * 
 * Fixes customer revenue and order counts to only include paid orders.
 * This corrects data where orders without payments were incorrectly counted.
 * 
 * Run: NEON_DATABASE_URL=your-url npx tsx src/migrations/recalculateCustomerStats.ts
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

async function recalculateAllCustomerStats() {
  const databaseUrl = process.env.NEON_DATABASE_URL;
  if (!databaseUrl) {
    console.error('❌ NEON_DATABASE_URL environment variable is required');
    process.exit(1);
  }

  initDatabase(databaseUrl);

  console.log('🔄 Starting customer stats recalculation...');
  console.log('   This will fix revenue to only count paid orders\n');

  try {
    // Get all customer IDs
    const customers = await query<{ id: number; email: string | null }>(
      `SELECT id, email FROM customers ORDER BY id`
    );

    console.log(`📊 Found ${customers.length} customers to update\n`);

    let updated = 0;
    let errors = 0;

    // Recalculate stats for each customer
    for (const customer of customers) {
      try {
        await query(
          `UPDATE customers
           SET total_orders = (
             SELECT COUNT(*) FROM orders 
             WHERE customer_id = $1 
             AND status IN ('completed', 'processing', 'shipped', 'delivered', 'success', 'successful', 'paid')
           ) + (
             SELECT COUNT(*) FROM custom_orders 
             WHERE customer_id = $1 
             AND status = 'paid'
           ),
           total_revenue = (
             SELECT COALESCE(SUM(total_gross), 0) FROM orders 
             WHERE customer_id = $1 
             AND status IN ('completed', 'processing', 'shipped', 'delivered', 'success', 'successful', 'paid')
           ) + (
             SELECT COALESCE(SUM(total_customer_paid), 0) FROM custom_orders 
             WHERE customer_id = $1 
             AND status = 'paid'
           ),
           first_order_date = (
             SELECT MIN(placed_at) FROM (
               SELECT placed_at FROM orders 
               WHERE customer_id = $1 
               AND status IN ('completed', 'processing', 'shipped', 'delivered', 'success', 'successful', 'paid')
               UNION ALL
               SELECT placed_at FROM custom_orders 
               WHERE customer_id = $1 
               AND status = 'paid'
             ) AS all_orders
           ),
           last_order_date = (
             SELECT MAX(placed_at) FROM (
               SELECT placed_at FROM orders 
               WHERE customer_id = $1 
               AND status IN ('completed', 'processing', 'shipped', 'delivered', 'success', 'successful', 'paid')
               UNION ALL
               SELECT placed_at FROM custom_orders 
               WHERE customer_id = $1 
               AND status = 'paid'
             ) AS all_orders
           ),
           updated_at = NOW()
           WHERE id = $1`,
          [customer.id]
        );

        updated++;
        if (updated % 100 === 0) {
          console.log(`   ✅ Updated ${updated}/${customers.length} customers...`);
        }
      } catch (error) {
        errors++;
        console.error(`   ❌ Error updating customer ${customer.id} (${customer.email || 'no email'}):`, error);
      }
    }

    console.log(`\n✅ Recalculation complete!`);
    console.log(`   Updated: ${updated} customers`);
    if (errors > 0) {
      console.log(`   Errors: ${errors} customers`);
    }

    // Show summary of changes
    const summary = await query<{
      total_customers: string;
      customers_with_revenue: string;
      total_revenue: string;
    }>(
      `SELECT 
        COUNT(*) as total_customers,
        COUNT(CASE WHEN total_revenue > 0 THEN 1 END) as customers_with_revenue,
        COALESCE(SUM(total_revenue), 0) as total_revenue
       FROM customers`
    );

    const stats = summary[0];
    console.log(`\n📈 Final Stats:`);
    console.log(`   Total customers: ${stats.total_customers}`);
    console.log(`   Customers with revenue: ${stats.customers_with_revenue}`);
    console.log(`   Total revenue: $${parseFloat(stats.total_revenue).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

  } catch (error) {
    console.error('❌ Error during recalculation:', error);
    process.exit(1);
  }
}

recalculateAllCustomerStats();


