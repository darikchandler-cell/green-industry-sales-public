/**
 * Test Shippo Cost Extraction
 * 
 * This script tests if we're correctly extracting costs from Shippo transactions
 * by checking a few real orders that should have costs.
 */

import 'dotenv/config';
import { initDatabase, query } from '../db.js';
import { loadConfig } from '../config.js';
import { getShippingCostForOrder } from '../sources/shippo.js';
import { getShippoConfig } from '../config.js';
import { getShippoCredentialForStore } from '../db.js';
import { decryptCredentials } from '../utils/encryption.js';

async function testCostExtraction() {
  console.log('🧪 Testing Shippo Cost Extraction\n');
  console.log('='.repeat(60));

  const config = loadConfig();
  initDatabase(config.databaseUrl);

  try {
    // Get orders that have Shippo costs already synced
    const syncedOrders = await query<{
      id: number;
      external_order_id: string;
      order_number: string | null;
      shipping_cost_actual: number | null;
      store_id: number;
    }>(`
      SELECT id, external_order_id, order_number, shipping_cost_actual, store_id
      FROM orders
      WHERE shipping_cost_actual IS NOT NULL
        AND shipping_cost_actual > 0
      ORDER BY placed_at DESC
      LIMIT 5
    `);

    if (syncedOrders.length === 0) {
      console.log('❌ No orders with synced costs found to test');
      return;
    }

    console.log(`Found ${syncedOrders.length} orders with synced costs to test\n`);

    for (const order of syncedOrders) {
      console.log(`\n📦 Testing Order ${order.id} (${order.external_order_id})`);
      console.log('-'.repeat(60));
      const dbCostValue = typeof order.shipping_cost_actual === 'string' 
        ? parseFloat(order.shipping_cost_actual) 
        : (order.shipping_cost_actual || 0);
      console.log(`Current DB cost: $${dbCostValue.toFixed(2)}`);
      console.log(`Store ID: ${order.store_id}`);

      // Get Shippo config for this store
      const credentialId = await getShippoCredentialForStore(order.store_id);
      
      if (!credentialId) {
        console.log('⚠️  No Shippo credential for this store');
        continue;
      }

      const credential = await query<{
        id: number;
        encrypted_data: string;
      }>(
        `SELECT id, encrypted_data
         FROM credentials
         WHERE id = $1 AND provider_type = 'shippo' AND is_active = true`,
        [credentialId]
      );

      if (credential.length === 0) {
        console.log('⚠️  Credential not found or inactive');
        continue;
      }

      const decrypted = await decryptCredentials(credential[0].encrypted_data);
      const apiKey = decrypted.apiKey as string;

      if (!apiKey) {
        console.log('⚠️  No API key in credential');
        continue;
      }

      console.log(`Fetching from Shippo API...`);
      
      const shippingData = await getShippingCostForOrder(
        { apiKey },
        order.external_order_id,
        order.order_number || undefined
      );

      if (shippingData) {
        console.log(`✅ Found shipping data:`);
        console.log(`   Outbound Cost: $${shippingData.outboundCost.toFixed(2)}`);
        console.log(`   Return Cost: $${shippingData.returnCost.toFixed(2)}`);
        console.log(`   Transactions: ${shippingData.transactions.length}`);
        
        // Check if costs match
        const dbCost = typeof order.shipping_cost_actual === 'string' 
          ? parseFloat(order.shipping_cost_actual) 
          : (order.shipping_cost_actual || 0);
        
        if (Math.abs(dbCost - shippingData.outboundCost) < 0.01) {
          console.log(`   ✅ Costs match!`);
        } else {
          console.log(`   ⚠️  Cost mismatch: DB has $${dbCost.toFixed(2)}, API returned $${shippingData.outboundCost.toFixed(2)}`);
        }

        // Show transaction details
        if (shippingData.transactions.length > 0) {
          console.log(`\n   Transaction details:`);
          shippingData.transactions.forEach((tx, idx) => {
            const txAny = tx as any;
            console.log(`   ${idx + 1}. Transaction ${tx.object_id}:`);
            console.log(`      Status: ${tx.status}`);
            console.log(`      Has total_price: ${!!txAny.total_price}`);
            console.log(`      Has price: ${!!txAny.price}`);
            console.log(`      Has rate: ${!!tx.rate}`);
            if (txAny.total_price) console.log(`      total_price: ${txAny.total_price}`);
            if (txAny.price) console.log(`      price: ${txAny.price}`);
            if (tx.rate && typeof tx.rate === 'object' && 'amount' in tx.rate) {
              console.log(`      rate.amount: ${tx.rate.amount}`);
            }
          });
        }
      } else {
        console.log(`❌ No shipping data found in Shippo`);
      }
    }

    console.log('\n' + '='.repeat(60));
    console.log('✅ Test complete!');

  } catch (error) {
    console.error('\n❌ Error during test:', error);
    if (error instanceof Error) {
      console.error('   Message:', error.message);
      console.error('   Stack:', error.stack);
    }
    process.exit(1);
  }
}

testCostExtraction()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('❌ Fatal error:', error);
    process.exit(1);
  });

