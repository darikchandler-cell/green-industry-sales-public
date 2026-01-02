/**
 * Direct search for missing Shippo costs
 * Searches Shippo API directly for orders that weren't matched in the bulk backfill
 */

// Load .env
if (process.env.NODE_ENV !== 'production') {
  try {
    const { config } = await import('dotenv');
    config({ path: '.env' });
  } catch {}
}

import { initDatabase, query, updateOrderShippingCost } from '../db.js';
import { loadConfig, getShippoConfig } from '../config.js';
import { decryptCredentials } from '../utils/encryption.js';
import { getShippingCostForOrder } from '../sources/shippo.js';
import { logger } from '../utils/logger.js';
import { sleep } from '../utils/rateLimiter.js';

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
      logger.info('Loaded Shippo credential from database', { credentialId: creds[0].id });
    }
  }

  if (!shippoConfig) {
    console.error('No Shippo config found');
    process.exit(1);
  }

  // Get missing orders
  const threeYearsAgo = new Date();
  threeYearsAgo.setFullYear(threeYearsAgo.getFullYear() - 3);

  const missingOrders = await query<{
    id: number;
    external_order_id: string | null;
    order_number: string | null;
    total_shipping: number | null;
    store_id: number;
  }>(`
    SELECT 
      id,
      external_order_id,
      order_number,
      total_shipping,
      store_id
    FROM orders
    WHERE shipping_cost_actual IS NULL
      AND total_shipping > 0
      AND placed_at >= $1
    ORDER BY placed_at DESC
  `, [threeYearsAgo]);

  console.log(`\n🔍 Searching Shippo for ${missingOrders.length} missing orders...\n`);
  console.log('='.repeat(60));

  let found = 0;
  let updated = 0;
  let notFound = 0;
  let errors = 0;

  for (let i = 0; i < missingOrders.length; i++) {
    const order = missingOrders[i];
    
    try {
      const orderId = order.external_order_id || order.order_number;
      if (!orderId) {
        notFound++;
        continue;
      }

      if (i > 0 && i % 10 === 0) {
        console.log(`\nProgress: ${i}/${missingOrders.length} (Found: ${found}, Updated: ${updated}, Not Found: ${notFound})\n`);
      }

      const shippingData = await getShippingCostForOrder(
        shippoConfig,
        orderId,
        order.order_number || undefined
      );

      if (shippingData && shippingData.outboundCost > 0) {
        found++;
        const customerPaid = order.total_shipping || 0;
        const shippingProfit = customerPaid > shippingData.outboundCost
          ? customerPaid - shippingData.outboundCost
          : 0;

        const allTrackingNumbers = [
          ...(shippingData.outboundTrackingNumbers || []).map(t => ({ trackingNumber: t.trackingNumber })),
          ...(shippingData.returnTrackingNumbers || []).map(t => ({ trackingNumber: t.trackingNumber })),
        ];

        await updateOrderShippingCost(
          order.id,
          shippingData.outboundCost,
          shippingProfit,
          null, // credential ID
          allTrackingNumbers.length > 0 ? allTrackingNumbers : null,
          shippingData.returnCost || null
        );

        updated++;
        console.log(`✅ [${i + 1}/${missingOrders.length}] Found and updated: Order ${orderId}`);
      } else {
        notFound++;
        if (notFound <= 10) {
          console.log(`❌ [${i + 1}/${missingOrders.length}] Not found: Order ${orderId}`);
        }
      }

      // Rate limiting - small delay between searches
      await sleep(500);
    } catch (error) {
      errors++;
      console.error(`⚠️  [${i + 1}/${missingOrders.length}] Error processing order ${order.external_order_id}:`, error instanceof Error ? error.message : 'Unknown');
    }
  }

  console.log(`\n${'='.repeat(60)}`);
  console.log(`\n📊 FINAL RESULTS:\n`);
  console.log(`   Total Searched: ${missingOrders.length}`);
  console.log(`   ✅ Found: ${found}`);
  console.log(`   ✅ Updated: ${updated}`);
  console.log(`   ❌ Not Found: ${notFound}`);
  console.log(`   ⚠️  Errors: ${errors}`);
  console.log('');

  process.exit(0);
}

main();






