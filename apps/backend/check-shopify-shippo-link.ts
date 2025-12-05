/**
 * Check Shopify order format and Shippo linking status
 */
import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, '../web/.env.local') });
config({ path: resolve(__dirname, '.env') });

import { initDatabase, query } from './src/db.js';
import { findShippoTransactionsByOrderId, type ShippoConfig } from './src/sources/shippo.js';
import { decryptCredentials } from './src/utils/encryption.js';

async function check() {
  initDatabase(process.env.NEON_DATABASE_URL!);
  
  // Check Shopify order format
  const orders = await query<any>(`
    SELECT o.id, o.external_order_id, o.order_number, o.total_shipping,
           s.name as store_name, s.id as store_id, s.platform
    FROM orders o
    JOIN stores s ON o.store_id = s.id
    WHERE s.platform = 'shopify'
    ORDER BY o.placed_at DESC
    LIMIT 10
  `);

  console.log('\n📋 Sample Shopify Orders:');
  orders.forEach((o: any, i: number) => {
    console.log(`  ${i+1}. external_order_id: ${o.external_order_id}`);
    console.log(`     order_number: ${o.order_number}`);
    console.log(`     total_shipping: $${o.total_shipping}`);
    console.log(`     store: ${o.store_name} (id: ${o.store_id})`);
    console.log('');
  });
  
  // Get the Shopify store ID
  const shopifyStoreId = orders[0]?.store_id;

  // Check if there's a Shippo association for the Shopify store
  const assoc = await query<any>(`
    SELECT sa.*, c.name as cred_name
    FROM store_associations sa
    JOIN credentials c ON sa.credential_id = c.id
    WHERE c.provider_type = 'shippo'
  `);

  console.log('\n📋 Shippo Store Associations:');
  if (assoc.length === 0) {
    console.log('  ❌ No Shippo associations found');
  } else {
    assoc.forEach((a: any, i: number) => {
      console.log(`  ${i+1}. store_id: ${a.store_id}, credential: ${a.cred_name}`);
      if (shopifyStoreId && a.store_id === shopifyStoreId) {
        console.log(`     ✅ This is the Shopify store association`);
      }
    });
  }

  // Check what Shippo credentials exist
  const creds = await query<any>(`
    SELECT id, name, provider_type, is_active
    FROM credentials
    WHERE provider_type = 'shippo'
  `);

  console.log('\n📋 Shippo Credentials:');
  if (creds.length === 0) {
    console.log('  ❌ No Shippo credentials found');
  } else {
    creds.forEach((c: any, i: number) => {
      console.log(`  ${i+1}. id: ${c.id}, name: ${c.name}, active: ${c.is_active}`);
    });
  }
  
  // Sample Shippo API to see what metadata looks like
  console.log('\n📋 Checking Shippo Transactions (first 5):');
  
  if (creds.length > 0) {
    // Get the first Shippo credential
    const credData = await query<any>(`
      SELECT encrypted_data FROM credentials WHERE id = $1
    `, [creds[0].id]);
    
    if (credData.length > 0) {
      try {
        const decrypted = await decryptCredentials(credData[0].encrypted_data);
        const apiKey = decrypted.apiKey as string;
        
        if (apiKey) {
          // Fetch a few transactions to see metadata format
          const response = await fetch('https://api.goshippo.com/transactions/?results=5', {
            headers: {
              'Authorization': `ShippoToken ${apiKey}`,
              'Content-Type': 'application/json',
            },
          });
          
          if (response.ok) {
            const data = await response.json() as any;
            console.log(`  Found ${data.results?.length || 0} transactions\n`);
            
            data.results?.forEach((t: any, i: number) => {
              console.log(`  ${i+1}. object_id: ${t.object_id}`);
              console.log(`     metadata: ${JSON.stringify(t.metadata)}`);
              console.log(`     tracking_number: ${t.tracking_number}`);
              console.log(`     status: ${t.status}`);
              console.log('');
            });
          } else {
            console.log(`  ❌ Shippo API error: ${response.status}`);
          }
        }
      } catch (e) {
        console.log(`  ❌ Error: ${e instanceof Error ? e.message : 'Unknown'}`);
      }
    }
  }
  
  // Check what format other platforms use that work with Shippo
  console.log('\n📋 Sample WooCommerce/Other Orders (for comparison):');
  const wooOrders = await query<any>(`
    SELECT o.id, o.external_order_id, o.order_number, o.shipping_cost_actual,
           s.name as store_name, s.platform
    FROM orders o
    JOIN stores s ON o.store_id = s.id
    WHERE s.platform != 'shopify'
      AND o.shipping_cost_actual IS NOT NULL
    ORDER BY o.placed_at DESC
    LIMIT 5
  `);
  
  if (wooOrders.length > 0) {
    wooOrders.forEach((o: any, i: number) => {
      console.log(`  ${i+1}. platform: ${o.platform}`);
      console.log(`     external_order_id: ${o.external_order_id}`);
      console.log(`     order_number: ${o.order_number}`);
      console.log(`     shipping_cost_actual: $${o.shipping_cost_actual}`);
      console.log('');
    });
  } else {
    console.log('  No other platform orders with shipping data found');
  }

  process.exit(0);
}

check().catch(err => {
  console.error('❌ Check failed:', err);
  process.exit(1);
});

