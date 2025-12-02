/**
 * Verify Customer Stats
 * 
 * Checks specific customer data to verify the recalculation worked correctly.
 * 
 * Run: NEON_DATABASE_URL=your-url npx tsx src/migrations/verifyCustomerStats.ts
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

async function verifyCustomerStats() {
  const databaseUrl = process.env.NEON_DATABASE_URL;
  if (!databaseUrl) {
    console.error('❌ NEON_DATABASE_URL environment variable is required');
    process.exit(1);
  }

  initDatabase(databaseUrl);

  console.log('🔍 Verifying customer stats...\n');

  try {
    // Check the specific customer mentioned
    const testCustomer = await query<{
      id: number;
      email: string | null;
      first_name: string | null;
      last_name: string | null;
      total_orders: number;
      total_revenue: number;
    }>(
      `SELECT id, email, first_name, last_name, total_orders, total_revenue 
       FROM customers 
       WHERE email = 'testing@example.com' 
       OR (first_name ILIKE '%ZMskyuza%' OR last_name ILIKE '%ZMskyuza%')`
    );

    if (testCustomer.length > 0) {
      console.log('📋 Customer Details:');
      for (const customer of testCustomer) {
        console.log(`\n   ID: ${customer.id}`);
        console.log(`   Name: ${customer.first_name || ''} ${customer.last_name || ''}`.trim() || '—');
        console.log(`   Email: ${customer.email || '—'}`);
        console.log(`   Total Orders: ${customer.total_orders}`);
        console.log(`   Total Revenue: $${customer.total_revenue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
      }
    } else {
      console.log('⚠️  Customer not found with email "testing@example.com" or name "ZMskyuza"');
    }

    // Check their actual orders
    if (testCustomer.length > 0) {
      const customerId = testCustomer[0].id;
      
      console.log('\n📦 Order Details:');
      
      // Regular orders
      const orders = await query<{
        id: number;
        status: string;
        total_gross: number;
        placed_at: Date;
      }>(
        `SELECT id, status, total_gross, placed_at 
         FROM orders 
         WHERE customer_id = $1 
         ORDER BY placed_at DESC`,
        [customerId]
      );

      if (orders.length > 0) {
        console.log(`\n   Regular Orders (${orders.length} total):`);
        let paidOrders = 0;
        let unpaidOrders = 0;
        let paidRevenue = 0;
        let unpaidRevenue = 0;

        for (const order of orders) {
          const isPaid = ['completed', 'processing', 'shipped', 'delivered', 'success', 'successful', 'paid'].includes(order.status.toLowerCase());
          const revenue = parseFloat(order.total_gross?.toString() || '0');
          
          if (isPaid) {
            paidOrders++;
            paidRevenue += revenue;
            console.log(`   ✅ Order #${order.id}: ${order.status} - $${revenue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (PAID)`);
          } else {
            unpaidOrders++;
            unpaidRevenue += revenue;
            console.log(`   ❌ Order #${order.id}: ${order.status} - $${revenue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (NOT PAID)`);
          }
        }

        console.log(`\n   Summary:`);
        console.log(`   Paid Orders: ${paidOrders} ($${paidRevenue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`);
        console.log(`   Unpaid Orders: ${unpaidOrders} ($${unpaidRevenue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`);
      }

      // Custom orders
      const customOrders = await query<{
        id: number;
        status: string;
        total_customer_paid: number;
        placed_at: Date;
      }>(
        `SELECT id, status, total_customer_paid, placed_at 
         FROM custom_orders 
         WHERE customer_id = $1 
         ORDER BY placed_at DESC`,
        [customerId]
      );

      if (customOrders.length > 0) {
        console.log(`\n   Custom Orders (${customOrders.length} total):`);
        let paidCustomOrders = 0;
        let unpaidCustomOrders = 0;
        let paidCustomRevenue = 0;
        let unpaidCustomRevenue = 0;

        for (const order of customOrders) {
          const isPaid = order.status === 'paid';
          const revenue = parseFloat(order.total_customer_paid?.toString() || '0');
          
          if (isPaid) {
            paidCustomOrders++;
            paidCustomRevenue += revenue;
            console.log(`   ✅ Order #${order.id}: ${order.status} - $${revenue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (PAID)`);
          } else {
            unpaidCustomOrders++;
            unpaidCustomRevenue += revenue;
            console.log(`   ❌ Order #${order.id}: ${order.status} - $${revenue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (NOT PAID)`);
          }
        }

        console.log(`\n   Summary:`);
        console.log(`   Paid Custom Orders: ${paidCustomOrders} ($${paidCustomRevenue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`);
        console.log(`   Unpaid Custom Orders: ${unpaidCustomOrders} ($${unpaidCustomRevenue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`);
      }

      // Expected vs actual revenue
      const paidRevenueTotal = orders.filter(o => ['completed', 'processing', 'shipped', 'delivered', 'success', 'successful', 'paid'].includes(o.status.toLowerCase()))
        .reduce((sum, o) => sum + parseFloat(o.total_gross?.toString() || '0'), 0);
      const paidCustomRevenueTotal = customOrders.filter(o => o.status === 'paid')
        .reduce((sum, o) => sum + parseFloat(o.total_customer_paid?.toString() || '0'), 0);
      const expectedRevenue = paidRevenueTotal + paidCustomRevenueTotal;
      const actualRevenue = testCustomer[0].total_revenue;
      
      console.log(`\n💰 Revenue Verification:`);
      console.log(`   Expected (paid orders only): $${expectedRevenue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
      console.log(`   Actual (customer.total_revenue): $${actualRevenue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
      
      if (Math.abs(expectedRevenue - actualRevenue) < 0.01) {
        console.log(`   ✅ MATCH - Revenue is correct!`);
      } else {
        console.log(`   ❌ MISMATCH - Revenue doesn't match!`);
        console.log(`   Difference: $${Math.abs(expectedRevenue - actualRevenue).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
      }
    }

    // Show top customers to verify overall data
    console.log('\n\n📊 Top 10 Customers by Revenue (for verification):');
    const topCustomers = await query<{
      id: number;
      email: string | null;
      first_name: string | null;
      last_name: string | null;
      total_orders: number;
      total_revenue: number;
    }>(
      `SELECT id, email, first_name, last_name, total_orders, total_revenue 
       FROM customers 
       WHERE total_revenue > 0 
       ORDER BY total_revenue DESC 
       LIMIT 10`
    );

    for (const customer of topCustomers) {
      const name = `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || '—';
      console.log(`   ${name.padEnd(30)} ${(customer.email || '—').padEnd(30)} ${customer.total_orders.toString().padStart(3)} orders  $${customer.total_revenue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
    }

  } catch (error) {
    console.error('❌ Error during verification:', error);
    process.exit(1);
  }
}

verifyCustomerStats();

