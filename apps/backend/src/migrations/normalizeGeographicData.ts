/**
 * Migration: Normalize Geographic Data
 * 
 * Updates existing country and state values to normalized ISO codes.
 * This fixes data inconsistencies like "US", "USA", "United States" -> "US"
 */

import { query } from '../db.js';
import { normalizeCountry, normalizeState } from '../utils/geographic.js';

interface GeographicRecord {
  id: number;
  shipping_country: string | null;
  shipping_state: string | null;
  billing_country?: string | null;
  billing_state?: string | null;
}

async function normalizeOrdersTable(): Promise<number> {
  console.log('Normalizing orders table...');
  
  // Get all orders with country/state data
  const orders = await query<GeographicRecord>(
    `SELECT id, shipping_country, shipping_state 
     FROM orders 
     WHERE shipping_country IS NOT NULL OR shipping_state IS NOT NULL`
  );
  
  let updated = 0;
  
  for (const order of orders) {
    const normalizedCountry = normalizeCountry(order.shipping_country);
    const normalizedState = normalizeState(order.shipping_state, normalizedCountry);
    
    // Only update if values changed
    const countryChanged = order.shipping_country !== normalizedCountry && normalizedCountry !== 'Unknown';
    const stateChanged = order.shipping_state !== normalizedState && normalizedState !== 'Unknown';
    
    if (countryChanged || stateChanged) {
      await query(
        `UPDATE orders SET 
          shipping_country = CASE WHEN $1 != 'Unknown' THEN $1 ELSE shipping_country END,
          shipping_state = CASE WHEN $2 != 'Unknown' THEN $2 ELSE shipping_state END
         WHERE id = $3`,
        [normalizedCountry, normalizedState, order.id]
      );
      updated++;
    }
  }
  
  console.log(`  Updated ${updated} orders`);
  return updated;
}

async function normalizeCustomOrdersTable(): Promise<number> {
  console.log('Normalizing custom_orders table...');
  
  const customOrders = await query<GeographicRecord>(
    `SELECT id, shipping_country, shipping_state 
     FROM custom_orders 
     WHERE shipping_country IS NOT NULL OR shipping_state IS NOT NULL`
  );
  
  let updated = 0;
  
  for (const order of customOrders) {
    const normalizedCountry = normalizeCountry(order.shipping_country);
    const normalizedState = normalizeState(order.shipping_state, normalizedCountry);
    
    const countryChanged = order.shipping_country !== normalizedCountry && normalizedCountry !== 'Unknown';
    const stateChanged = order.shipping_state !== normalizedState && normalizedState !== 'Unknown';
    
    if (countryChanged || stateChanged) {
      await query(
        `UPDATE custom_orders SET 
          shipping_country = CASE WHEN $1 != 'Unknown' THEN $1 ELSE shipping_country END,
          shipping_state = CASE WHEN $2 != 'Unknown' THEN $2 ELSE shipping_state END
         WHERE id = $3`,
        [normalizedCountry, normalizedState, order.id]
      );
      updated++;
    }
  }
  
  console.log(`  Updated ${updated} custom orders`);
  return updated;
}

async function normalizeCustomersTable(): Promise<number> {
  console.log('Normalizing customers table...');
  
  const customers = await query<GeographicRecord>(
    `SELECT id, shipping_country, shipping_state, billing_country, billing_state 
     FROM customers 
     WHERE shipping_country IS NOT NULL 
        OR shipping_state IS NOT NULL 
        OR billing_country IS NOT NULL 
        OR billing_state IS NOT NULL`
  );
  
  let updated = 0;
  
  for (const customer of customers) {
    const normalizedShippingCountry = normalizeCountry(customer.shipping_country);
    const normalizedShippingState = normalizeState(customer.shipping_state, normalizedShippingCountry);
    const normalizedBillingCountry = normalizeCountry(customer.billing_country);
    const normalizedBillingState = normalizeState(customer.billing_state, normalizedBillingCountry);
    
    const shippingCountryChanged = customer.shipping_country !== normalizedShippingCountry && normalizedShippingCountry !== 'Unknown';
    const shippingStateChanged = customer.shipping_state !== normalizedShippingState && normalizedShippingState !== 'Unknown';
    const billingCountryChanged = customer.billing_country !== normalizedBillingCountry && normalizedBillingCountry !== 'Unknown';
    const billingStateChanged = customer.billing_state !== normalizedBillingState && normalizedBillingState !== 'Unknown';
    
    if (shippingCountryChanged || shippingStateChanged || billingCountryChanged || billingStateChanged) {
      await query(
        `UPDATE customers SET 
          shipping_country = CASE WHEN $1 != 'Unknown' THEN $1 ELSE shipping_country END,
          shipping_state = CASE WHEN $2 != 'Unknown' THEN $2 ELSE shipping_state END,
          billing_country = CASE WHEN $3 != 'Unknown' THEN $3 ELSE billing_country END,
          billing_state = CASE WHEN $4 != 'Unknown' THEN $4 ELSE billing_state END,
          updated_at = NOW()
         WHERE id = $5`,
        [normalizedShippingCountry, normalizedShippingState, normalizedBillingCountry, normalizedBillingState, customer.id]
      );
      updated++;
    }
  }
  
  console.log(`  Updated ${updated} customers`);
  return updated;
}

async function showSummaryBefore(): Promise<void> {
  console.log('\n=== Before Migration ===');
  
  const orderCountries = await query<{ country: string; count: string }>(
    `SELECT shipping_country as country, COUNT(*) as count 
     FROM orders 
     WHERE shipping_country IS NOT NULL 
     GROUP BY shipping_country 
     ORDER BY count DESC 
     LIMIT 20`
  );
  
  console.log('\nTop Countries in Orders (before):');
  for (const row of orderCountries) {
    console.log(`  ${row.country}: ${row.count} orders`);
  }
}

async function showSummaryAfter(): Promise<void> {
  console.log('\n=== After Migration ===');
  
  const orderCountries = await query<{ country: string; count: string }>(
    `SELECT shipping_country as country, COUNT(*) as count 
     FROM orders 
     WHERE shipping_country IS NOT NULL 
     GROUP BY shipping_country 
     ORDER BY count DESC 
     LIMIT 20`
  );
  
  console.log('\nTop Countries in Orders (after):');
  for (const row of orderCountries) {
    console.log(`  ${row.country}: ${row.count} orders`);
  }
}

export async function runMigration(): Promise<void> {
  console.log('===========================================');
  console.log('Geographic Data Normalization Migration');
  console.log('===========================================\n');
  
  await showSummaryBefore();
  
  console.log('\n--- Starting Migration ---\n');
  
  const ordersUpdated = await normalizeOrdersTable();
  const customOrdersUpdated = await normalizeCustomOrdersTable();
  const customersUpdated = await normalizeCustomersTable();
  
  console.log('\n--- Migration Complete ---\n');
  console.log(`Total records updated:`);
  console.log(`  Orders: ${ordersUpdated}`);
  console.log(`  Custom Orders: ${customOrdersUpdated}`);
  console.log(`  Customers: ${customersUpdated}`);
  
  await showSummaryAfter();
  
  console.log('\n===========================================\n');
}

// Run migration if executed directly
const isMainModule = import.meta.url === `file://${process.argv[1]}`;
if (isMainModule) {
  runMigration()
    .then(() => {
      console.log('Migration completed successfully');
      process.exit(0);
    })
    .catch((error) => {
      console.error('Migration failed:', error);
      process.exit(1);
    });
}

