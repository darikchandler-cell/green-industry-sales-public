import 'dotenv/config';
import { query, initDatabase, updateOrderShippingCost, getShippoCredentialForStore } from '../db.js';
import { loadConfig } from '../config.js';
import { getShippingCostForOrder, type ShippoConfig } from '../sources/shippo.js';
import { decryptCredentials } from '../utils/encryption.js';
import { logger } from '../utils/logger.js';

const log = logger.child({ operation: 'force_resync_tracking' });

async function forceResyncTracking() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);
  
  // Orders we found with multiple labels
  const orderNumbers = ['111', '112', '113', '114', '40720', '48562', '48669', '48723', '48739', '48742'];
  
  console.log(`\n=== Force Re-syncing ${orderNumbers.length} Orders for Multiple Tracking Numbers ===\n`);
  
  // Get Shippo config for store 2
  const credentialId = await getShippoCredentialForStore(2);
  if (!credentialId) {
    console.log('No Shippo credential found for store 2');
    process.exit(1);
  }
  
  const credential = await query<{ encrypted_data: string }>(
    `SELECT encrypted_data FROM credentials WHERE id = $1 AND provider_type = 'shippo'`,
    [credentialId]
  );
  
  if (credential.length === 0) {
    console.log('Credential not found');
    process.exit(1);
  }
  
  const decrypted = await decryptCredentials(credential[0].encrypted_data);
  const apiKey = decrypted.apiKey as string;
  const shippoConfig: ShippoConfig = { apiKey };
  
  let updated = 0;
  let errors = 0;
  
  for (const orderNum of orderNumbers) {
    try {
      // Find the order
      const orders = await query<{
        id: number;
        store_id: number;
        external_order_id: string;
        total_shipping: number | null;
        shipping_cost_actual: number | null;
      }>(
        `SELECT id, store_id, external_order_id, total_shipping, shipping_cost_actual
         FROM orders
         WHERE external_order_id = $1
         LIMIT 1`,
        [orderNum]
      );
      
      if (orders.length === 0) {
        console.log(`⚠️  Order ${orderNum} not found in database`);
        continue;
      }
      
      const order = orders[0];
      
      // Get shipping data from Shippo
      const shippingData = await getShippingCostForOrder(
        shippoConfig,
        order.external_order_id,
        order.external_order_id
      );
      
      if (!shippingData) {
        console.log(`⚠️  No Shippo data found for order ${orderNum}`);
        continue;
      }
      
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
      
      const trackingCount = shippingData.trackingNumbers?.length || 0;
      console.log(`✅ Order ${orderNum} (ID: ${order.id}): Updated with ${trackingCount} tracking number(s)`);
      if (trackingCount > 1) {
        console.log(`   Tracking: ${shippingData.trackingNumbers?.map(t => t.trackingNumber).join(', ')}`);
      }
      
      updated++;
      
      // Rate limiting
      await new Promise(resolve => setTimeout(resolve, 1000));
      
    } catch (error) {
      console.error(`❌ Error syncing order ${orderNum}:`, error instanceof Error ? error.message : 'Unknown');
      errors++;
    }
  }
  
  console.log(`\n=== Summary ===`);
  console.log(`Updated: ${updated} orders`);
  console.log(`Errors: ${errors} orders`);
  
  // Verify the results
  const stats = await query<{
    total_tracking: string;
    orders_with_multiple: string;
  }>(`
    SELECT 
      COUNT(*) as total_tracking,
      COUNT(DISTINCT CASE WHEN cnt > 1 THEN order_id END) as orders_with_multiple
    FROM (
      SELECT order_id, COUNT(*) as cnt
      FROM order_tracking_numbers
      GROUP BY order_id
    ) subq
  `);
  
  console.log(`\nNew Stats:`);
  console.log(`  Total tracking numbers: ${stats[0].total_tracking}`);
  console.log(`  Orders with multiple tracking: ${stats[0].orders_with_multiple || '0'}`);
  
  process.exit(0);
}

forceResyncTracking();

