/**
 * Test script to verify phone numbers are being captured
 */

import { config } from 'dotenv';

// Load .env file for local development
if (process.env.NODE_ENV !== 'production') {
  try {
    config({ path: '.env' });
  } catch {
    // dotenv not available, skip
  }
}

import { initDatabase, query } from './db.js';
import { loadConfig } from './config.js';

async function verifyPhoneNumbers() {
  try {
    const config = loadConfig();
    initDatabase(config.databaseUrl);
    
    console.log('\n=== Phone Number Verification ===\n');
    
    // Check orders with phone numbers
    const ordersWithPhone = await query<{
      id: number;
      external_order_id: string;
      order_number: string | null;
      customer_phone: string | null;
      customer_email: string | null;
      customer_name: string | null;
      platform: string;
      store_name: string;
      placed_at: Date;
    }>(
      `SELECT 
        o.id,
        o.external_order_id,
        o.order_number,
        o.customer_phone,
        o.customer_email,
        o.customer_name,
        s.platform,
        s.name as store_name,
        o.placed_at
      FROM orders o
      JOIN stores s ON o.store_id = s.id
      WHERE o.customer_phone IS NOT NULL
        AND o.customer_phone != ''
      ORDER BY o.placed_at DESC
      LIMIT 20`
    );
    
    console.log(`Orders with phone numbers: ${ordersWithPhone.length}\n`);
    
    if (ordersWithPhone.length > 0) {
      console.log('Recent orders with phone numbers:');
      for (const order of ordersWithPhone) {
        console.log(`  ${order.store_name} (${order.platform}):`);
        console.log(`    Order: ${order.order_number || order.external_order_id}`);
        console.log(`    Phone: ${order.customer_phone}`);
        console.log(`    Email: ${order.customer_email || 'N/A'}`);
        console.log(`    Name: ${order.customer_name || 'N/A'}`);
        console.log(`    Date: ${order.placed_at.toISOString()}`);
        console.log('');
      }
    } else {
      console.log('⚠️  No orders with phone numbers found yet.');
      console.log('   Phone numbers will be captured for new orders going forward.');
    }
    
    // Check customers with phone (aggregated)
    const customersWithPhone = await query<{
      id: number;
      email: string | null;
      phone: string | null;
      direct_phone: string | null;
      order_phone: string | null;
      custom_order_phone: string | null;
    }>(
      `SELECT 
        c.id,
        c.email,
        c.phone as direct_phone,
        COALESCE(c.phone, oo.customer_phone, co.customer_phone) as phone,
        oo.customer_phone as order_phone,
        co.customer_phone as custom_order_phone
      FROM customers c
      LEFT JOIN LATERAL (
        SELECT customer_phone
        FROM orders
        WHERE customer_id = c.id 
          AND customer_phone IS NOT NULL
          AND customer_phone != ''
        ORDER BY placed_at DESC
        LIMIT 1
      ) oo ON true
      LEFT JOIN LATERAL (
        SELECT customer_phone
        FROM custom_orders
        WHERE customer_id = c.id 
          AND customer_phone IS NOT NULL
          AND customer_phone != ''
        ORDER BY placed_at DESC
        LIMIT 1
      ) co ON true
      WHERE COALESCE(c.phone, oo.customer_phone, co.customer_phone) IS NOT NULL
        AND COALESCE(c.phone, oo.customer_phone, co.customer_phone) != ''
      LIMIT 10`
    );
    
    console.log(`\nCustomers with phone (aggregated): ${customersWithPhone.length}\n`);
    
    if (customersWithPhone.length > 0) {
      console.log('Sample customers with phone numbers:');
      for (const customer of customersWithPhone.slice(0, 5)) {
        console.log(`  Customer ${customer.id}: ${customer.email || 'N/A'}`);
        console.log(`    Direct phone: ${customer.direct_phone || 'N/A'}`);
        console.log(`    From orders: ${customer.order_phone || 'N/A'}`);
        console.log(`    From custom_orders: ${customer.custom_order_phone || 'N/A'}`);
        console.log(`    Aggregated: ${customer.phone}`);
        console.log('');
      }
    }
    
    // Statistics
    const stats = await query<{
      total_orders: string;
      orders_with_phone: string;
      total_customers: string;
      customers_with_phone: string;
    }>(
      `SELECT 
        (SELECT COUNT(*) FROM orders) as total_orders,
        (SELECT COUNT(*) FROM orders WHERE customer_phone IS NOT NULL AND customer_phone != '') as orders_with_phone,
        (SELECT COUNT(*) FROM customers) as total_customers,
        (SELECT COUNT(*) FROM customers c
         LEFT JOIN LATERAL (
           SELECT customer_phone FROM orders WHERE customer_id = c.id AND customer_phone IS NOT NULL AND customer_phone != '' ORDER BY placed_at DESC LIMIT 1
         ) oo ON true
         LEFT JOIN LATERAL (
           SELECT customer_phone FROM custom_orders WHERE customer_id = c.id AND customer_phone IS NOT NULL AND customer_phone != '' ORDER BY placed_at DESC LIMIT 1
         ) co ON true
         WHERE COALESCE(c.phone, oo.customer_phone, co.customer_phone) IS NOT NULL
           AND COALESCE(c.phone, oo.customer_phone, co.customer_phone) != '') as customers_with_phone`
    );
    
    const s = stats[0];
    console.log('=== Statistics ===');
    console.log(`Total Orders: ${s.total_orders}`);
    console.log(`Orders with Phone: ${s.orders_with_phone} (${((parseInt(s.orders_with_phone) / parseInt(s.total_orders)) * 100).toFixed(1)}%)`);
    console.log(`Total Customers: ${s.total_customers}`);
    console.log(`Customers with Phone: ${s.customers_with_phone} (${((parseInt(s.customers_with_phone) / parseInt(s.total_customers)) * 100).toFixed(1)}%)`);
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

verifyPhoneNumbers();

