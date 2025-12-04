import 'dotenv/config';
import { query, initDatabase, updateOrderShippingCost, getShippoCredentialForStore } from '../db.js';
import { loadConfig } from '../config.js';
import { getShippingCostForOrder, type ShippoConfig } from '../sources/shippo.js';
import { decryptCredentials } from '../utils/encryption.js';
import { logger } from '../utils/logger.js';

const log = logger.child({ operation: 'resync_all_tracking' });

async function resyncAllTracking() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);
  
  console.log(`\n=== Re-syncing All Orders with Shipping Costs ===\n`);
  
  // Get all orders with shipping costs from store 2 (has Shippo association)
  const orders = await query<{
    id: number;
    store_id: number;
    external_order_id: string;
    total_shipping: number | null;
    shipping_cost_actual: number | null;
  }>(
    `SELECT id, store_id, external_order_id, total_shipping, shipping_cost_actual
     FROM orders
     WHERE store_id = 2
       AND shipping_cost_actual IS NOT NULL
     ORDER BY id DESC
     LIMIT 100`
  );
  
  console.log(`Found ${orders.length} orders to re-sync\n`);
  
  // Get Shippo config
  const credentialId = await getShippoCredentialForStore(2);
  if (!credentialId) {
    console.log('No Shippo credential found for store 2');
    process.exit(1);
  }
  
  const credential = await query<{ encrypted_data: string }>(
    `SELECT encrypted_data FROM credentials WHERE id = $1 AND provider_type = 'shippo'`,
    [credentialId]
  );
  
  const decrypted = await decryptCredentials(credential[0].encrypted_data);
  const apiKey = decrypted.apiKey as string;
  const shippoConfig: ShippoConfig = { apiKey };
  
  let updated = 0;
  let errors = 0;
  let foundMultiple = 0;
  
  for (const order of orders) {
    try {
      // Get shipping data from Shippo
      const shippingData = await getShippingCostForOrder(
        shippoConfig,
        order.external_order_id,
        order.external_order_id
      );
      
      if (!shippingData) {
        continue;
      }
      
      const trackingCount = shippingData.trackingNumbers?.length || 0;
      
      // Check current tracking count
      const currentTracking = await query<{ count: string }>(
        `SELECT COUNT(*) as count FROM order_tracking_numbers WHERE order_id = $1`,
        [order.id]
      );
      const currentCount = parseInt(currentTracking[0].count);
      
      // Only update if we found more tracking numbers
      if (trackingCount > currentCount) {
        // Calculate shipping profit
        const customerPaid = order.total_shipping || 0;
        const shippingProfit = customerPaid > shippingData.cost 
          ? customerPaid - shippingData.cost 
          : 0;
        
        // Update order with all tracking numbers
        await updateOrderShippingCost(
          order.id,
          shippingData.cost,
          shippingProfit,
          credentialId,
          shippingData.trackingNumbers || null
        );
        
        if (trackingCount > 1) {
          foundMultiple++;
          console.log(`✅ Order ${order.external_order_id} (ID: ${order.id}): Found ${trackingCount} tracking numbers (was ${currentCount})`);
        }
        
        updated++;
      }
      
      // Rate limiting
      await new Promise(resolve => setTimeout(resolve, 500));
      
    } catch (error) {
      log.debug('Error syncing order', { orderId: order.id, error: error instanceof Error ? error.message : 'Unknown' });
      errors++;
    }
  }
  
  console.log(`\n=== Summary ===`);
  console.log(`Updated: ${updated} orders`);
  console.log(`Found multiple labels: ${foundMultiple} orders`);
  console.log(`Errors: ${errors} orders`);
  
  // Final stats
  const stats = await query<{
    total_tracking: string;
    orders_with_multiple: string;
    avg_tracking: string;
  }>(`
    SELECT 
      COUNT(*) as total_tracking,
      COUNT(DISTINCT CASE WHEN cnt > 1 THEN order_id END) as orders_with_multiple,
      ROUND(COUNT(*)::numeric / NULLIF(COUNT(DISTINCT order_id), 0), 2) as avg_tracking
    FROM (
      SELECT order_id, COUNT(*) as cnt
      FROM order_tracking_numbers
      GROUP BY order_id
    ) subq
  `);
  
  console.log(`\nFinal Stats:`);
  console.log(`  Total tracking numbers: ${stats[0].total_tracking}`);
  console.log(`  Orders with multiple tracking: ${stats[0].orders_with_multiple || '0'}`);
  console.log(`  Average tracking per order: ${stats[0].avg_tracking || '1.00'}`);
  
  process.exit(0);
}

resyncAllTracking();

