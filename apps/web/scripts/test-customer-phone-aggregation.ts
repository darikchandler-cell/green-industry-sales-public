/**
 * Test script to verify customer phone number aggregation
 * Tests that phone numbers are correctly aggregated from custom_orders when customer.phone is null
 */

import { query } from '../lib/db';

async function testPhoneAggregation() {
  console.log('Testing customer phone number aggregation...\n');

  try {
    // Test 1: Check customers with direct phone numbers
    console.log('Test 1: Customers with direct phone numbers');
    const customersWithPhone = await query<{ id: number; email: string | null; phone: string | null }>(
      `SELECT id, email, phone 
       FROM customers 
       WHERE phone IS NOT NULL AND phone != ''
       LIMIT 5`
    );
    console.log(`Found ${customersWithPhone.length} customers with direct phone numbers`);
    customersWithPhone.forEach(c => {
      console.log(`  - Customer ${c.id}: ${c.email} -> ${c.phone}`);
    });
    console.log('');

    // Test 2: Check customers without phone but with phone in custom_orders
    console.log('Test 2: Customers without phone but with phone in custom_orders');
    const customersWithoutPhone = await query<{
      customer_id: number;
      customer_email: string | null;
      customer_phone: string | null;
    }>(
      `SELECT DISTINCT customer_id, customer_email, customer_phone
       FROM custom_orders
       WHERE customer_id IS NOT NULL
         AND customer_phone IS NOT NULL
         AND customer_phone != ''
         AND customer_id IN (
           SELECT id FROM customers WHERE phone IS NULL OR phone = ''
         )
       LIMIT 5`
    );
    console.log(`Found ${customersWithoutPhone.length} customers with phone in orders but not in customer record`);
    customersWithoutPhone.forEach(c => {
      console.log(`  - Customer ${c.customer_id}: ${c.customer_email} -> ${c.customer_phone} (from order)`);
    });
    console.log('');

    // Test 3: Test the actual aggregation query
    console.log('Test 3: Testing COALESCE aggregation query');
    const aggregatedCustomers = await query<{
      id: number;
      email: string | null;
      phone: string | null;
      customer_phone: string | null;
      aggregated_phone: string | null;
    }>(
      `SELECT
        c.id, 
        c.email, 
        c.phone,
        co.customer_phone,
        COALESCE(c.phone, co.customer_phone) as aggregated_phone
      FROM customers c
      LEFT JOIN LATERAL (
        SELECT customer_phone
        FROM custom_orders
        WHERE customer_id = c.id 
          AND customer_phone IS NOT NULL
          AND customer_phone != ''
        ORDER BY placed_at DESC
        LIMIT 1
      ) co ON true
      WHERE (c.phone IS NULL OR c.phone = '') 
        AND co.customer_phone IS NOT NULL
      LIMIT 10`
    );
    console.log(`Found ${aggregatedCustomers.length} customers where aggregation would fill in phone`);
    aggregatedCustomers.forEach(c => {
      console.log(`  - Customer ${c.id}: ${c.email}`);
      console.log(`    Direct phone: ${c.phone || 'NULL'}`);
      console.log(`    Order phone: ${c.customer_phone || 'NULL'}`);
      console.log(`    Aggregated: ${c.aggregated_phone || 'NULL'}`);
    });
    console.log('');

    // Test 4: Test the full query from the API
    console.log('Test 4: Testing full API query (first 5 customers)');
    const fullQueryResult = await query<{
      id: number;
      email: string | null;
      phone: string | null;
      firstName: string | null;
      lastName: string | null;
    }>(
      `SELECT
        c.id, 
        c.email, 
        COALESCE(c.phone, co.customer_phone) as phone,
        c.first_name as "firstName", 
        c.last_name as "lastName"
      FROM customers c
      LEFT JOIN LATERAL (
        SELECT customer_phone
        FROM custom_orders
        WHERE customer_id = c.id 
          AND customer_phone IS NOT NULL
          AND customer_phone != ''
        ORDER BY placed_at DESC
        LIMIT 1
      ) co ON true
      ORDER BY c.total_revenue DESC
      LIMIT 5`
    );
    console.log('Sample results from full query:');
    fullQueryResult.forEach(c => {
      const name = c.firstName || c.lastName 
        ? `${c.firstName || ''} ${c.lastName || ''}`.trim()
        : 'N/A';
      console.log(`  - Customer ${c.id}: ${name} (${c.email}) -> Phone: ${c.phone || 'NULL'}`);
    });
    console.log('');

    // Test 5: Count statistics
    console.log('Test 5: Statistics');
    const stats = await queryOne<{
      total_customers: string;
      customers_with_direct_phone: string;
      customers_with_order_phone: string;
      customers_with_aggregated_phone: string;
    }>(
      `SELECT
        (SELECT COUNT(*) FROM customers) as total_customers,
        (SELECT COUNT(*) FROM customers WHERE phone IS NOT NULL AND phone != '') as customers_with_direct_phone,
        (SELECT COUNT(*) FROM customers c
         WHERE (c.phone IS NULL OR c.phone = '')
           AND EXISTS (
             SELECT 1 FROM custom_orders co
             WHERE co.customer_id = c.id
               AND co.customer_phone IS NOT NULL
               AND co.customer_phone != ''
           )) as customers_with_order_phone,
        (SELECT COUNT(*) FROM customers c
         LEFT JOIN LATERAL (
           SELECT customer_phone
           FROM custom_orders
           WHERE customer_id = c.id 
             AND customer_phone IS NOT NULL
             AND customer_phone != ''
           ORDER BY placed_at DESC
           LIMIT 1
         ) co ON true
         WHERE COALESCE(c.phone, co.customer_phone) IS NOT NULL
           AND COALESCE(c.phone, co.customer_phone) != '') as customers_with_aggregated_phone`
    );
    
    if (stats) {
      console.log('Phone number coverage:');
      console.log(`  Total customers: ${stats.total_customers}`);
      console.log(`  With direct phone: ${stats.customers_with_direct_phone}`);
      console.log(`  With phone in orders (but not direct): ${stats.customers_with_order_phone}`);
      console.log(`  With aggregated phone (direct or from orders): ${stats.customers_with_aggregated_phone}`);
      const coverage = (parseInt(stats.customers_with_aggregated_phone) / parseInt(stats.total_customers) * 100).toFixed(1);
      console.log(`  Coverage: ${coverage}%`);
    }

    console.log('\n✅ All tests completed successfully!');
  } catch (error) {
    console.error('❌ Test failed:', error);
    if (error instanceof Error) {
      console.error('Error details:', error.message);
      console.error('Stack:', error.stack);
    }
    process.exit(1);
  }
}

// Helper function for queryOne
async function queryOne<T>(sql: string, params: unknown[] = []): Promise<T | null> {
  const results = await query<T>(sql, params);
  return results[0] || null;
}

// Run the test
testPhoneAggregation()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });

