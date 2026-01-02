/**
 * Debug script to investigate Shippo transaction metadata vs database order numbers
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

import { initDatabase, query } from './src/db.js';
import { loadConfig, getShippoConfig } from './src/config.js';
import { decryptCredentials } from './src/utils/encryption.js';
import fetch from 'node-fetch';

async function main() {
  const cfg = loadConfig();
  initDatabase(cfg.databaseUrl);

  // Get Shippo config
  let shippoConfig = getShippoConfig(cfg);
  if (!shippoConfig) {
    const creds = await query<{ id: number; encrypted_data: string }>(
      `SELECT id, encrypted_data FROM credentials WHERE provider_type = 'shippo' AND is_active = true LIMIT 1`
    );
    if (creds.length > 0) {
      const decrypted = await decryptCredentials(creds[0].encrypted_data);
      shippoConfig = { apiKey: decrypted.apiKey as string };
    }
  }

  if (!shippoConfig) {
    console.log('No Shippo config found');
    process.exit(1);
  }

  console.log('\n🔍 SAMPLING SHIPPO TRANSACTION METADATA\n');
  console.log('='.repeat(60));

  // Fetch some recent transactions
  const url = 'https://api.goshippo.com/transactions/?page=1&results=50';
  const response = await fetch(url, {
    headers: {
      'Authorization': `ShippoToken ${shippoConfig.apiKey}`,
      'Content-Type': 'application/json',
    },
  });

  const data = await response.json() as { results: any[] };
  const transactions = data.results || [];

  console.log(`📦 Sample Shippo Transactions (${transactions.length}):\n`);
  
  const sampleTransactions: Array<{ metadata: any; object_id: string; status: string; tracking?: string }> = [];
  
  for (let i = 0; i < Math.min(20, transactions.length); i++) {
    const t = transactions[i];
    const metadata = t.metadata;
    const metadataStr = typeof metadata === 'string' ? metadata : JSON.stringify(metadata);
    
    sampleTransactions.push({
      metadata,
      object_id: t.object_id,
      status: t.status,
      tracking: t.tracking_number,
    });
    
    console.log(`Transaction ${i + 1}:`);
    console.log(`   Object ID: ${t.object_id}`);
    console.log(`   Status: ${t.status}`);
    console.log(`   Metadata: ${metadataStr}`);
    console.log(`   Metadata Type: ${typeof metadata}`);
    if (t.tracking_number) {
      console.log(`   Tracking: ${t.tracking_number}`);
    }
    console.log('');
  }

  // Now get sample orders from database
  console.log('\n📋 Sample Orders from Database:\n');
  const orders = await query<{
    id: number;
    external_order_id: string;
    order_number: string | null;
    placed_at: Date;
    total_shipping: number;
  }>(`
    SELECT 
      id,
      external_order_id,
      order_number,
      placed_at,
      total_shipping
    FROM orders
    WHERE placed_at >= NOW() - INTERVAL '90 days'
      AND total_shipping > 0
      AND shipping_cost_actual IS NULL
    ORDER BY placed_at DESC
    LIMIT 20
  `);

  orders.forEach((order, i) => {
    console.log(`Order ${i + 1}:`);
    console.log(`   ID: ${order.id}`);
    console.log(`   External ID: ${order.external_order_id}`);
    console.log(`   Order Number: ${order.order_number || '(null)'}`);
    console.log(`   Placed: ${new Date(order.placed_at).toLocaleDateString()}`);
    console.log('');
  });

  // Try to match manually
  console.log('\n🔗 ATTEMPTING MANUAL MATCHING:\n');
  console.log('='.repeat(60));
  
  let matchesFound = 0;
  for (const order of orders.slice(0, 10)) {
    const extId = order.external_order_id;
    const orderNum = order.order_number;
    
    console.log(`\nLooking for order: ${extId} (order_number: ${orderNum || 'null'})`);
    
    // Try to find matching transaction
    for (const trans of sampleTransactions) {
      const metadata = trans.metadata;
      let metadataStr = '';
      
      if (typeof metadata === 'string') {
        metadataStr = metadata;
      } else if (metadata && typeof metadata === 'object') {
        metadataStr = JSON.stringify(metadata);
      }
      
      // Check if metadata contains the order number
      if (metadataStr.includes(extId) || (orderNum && metadataStr.includes(orderNum))) {
        console.log(`   ✅ MATCH FOUND!`);
        console.log(`      Transaction: ${trans.object_id}`);
        console.log(`      Metadata: ${metadataStr}`);
        matchesFound++;
        break;
      }
    }
  }
  
  console.log(`\n\n📊 Summary: ${matchesFound} potential matches found in sample`);
  
  process.exit(0);
}

main();






