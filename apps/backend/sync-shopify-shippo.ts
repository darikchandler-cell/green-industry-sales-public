/**
 * Sync Shippo Shipping Costs for Shopify Orders
 * Links via order_number or external_order_id
 */
import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, '../web/.env.local') });
config({ path: resolve(__dirname, '.env') });

import { initDatabase, query, updateOrderShippingCost } from './src/db.js';
import { getShippingCostForOrder } from './src/sources/shippo.js';
import { decryptCredentials } from './src/utils/encryption.js';

interface ShippoConfig {
  apiKey: string;
}

async function syncShippo() {
  initDatabase(process.env.NEON_DATABASE_URL!);
  
  console.log('📦 Syncing Shippo Shipping Costs for Shopify Orders\n');
  console.log('='.repeat(60));
  
  // Get Shippo credentials
  console.log('\n📋 Step 1: Loading Shippo credentials...');
  
  const shippoCredentials = await query<{
    id: number;
    encrypted_data: string;
  }>(`
    SELECT id, encrypted_data
    FROM credentials
    WHERE provider_type = 'shippo' AND is_active = true
    LIMIT 1
  `);
  
  if (shippoCredentials.length === 0) {
    console.log('❌ No Shippo credentials found');
    process.exit(1);
  }
  
  const decrypted = await decryptCredentials(shippoCredentials[0].encrypted_data);
  const shippoConfig: ShippoConfig = {
    apiKey: decrypted.apiKey as string,
  };
  const credentialId = shippoCredentials[0].id;
  
  console.log(`   ✅ Shippo credentials loaded (ID: ${credentialId})`);
  
  // Get Shopify orders missing shipping cost
  console.log('\n📋 Step 2: Finding Shopify orders without shipping cost...');
  
  const orders = await query<{
    id: number;
    store_id: number;
    external_order_id: string;
    order_number: string | null;
    total_shipping: number | null;
    placed_at: Date;
  }>(`
    SELECT o.id, o.store_id, o.external_order_id, o.order_number, o.total_shipping, o.placed_at
    FROM orders o
    JOIN stores s ON s.id = o.store_id
    WHERE s.platform = 'shopify'
      AND o.shipping_cost_actual IS NULL
    ORDER BY o.placed_at DESC
    LIMIT 500
  `);
  
  console.log(`   Found ${orders.length} orders to process`);
  
  if (orders.length === 0) {
    console.log('   All Shopify orders already have shipping costs!');
    process.exit(0);
  }
  
  // Process each order
  console.log('\n📋 Step 3: Fetching shipping costs from Shippo...');
  
  let updated = 0;
  let notFound = 0;
  let errors = 0;
  
  for (let i = 0; i < orders.length; i++) {
    const order = orders[i];
    
    try {
      // Try to find shipping data by order number or external ID
      // Shopify order numbers look like "#LD1429" - keep the # as Shippo stores "Order #LD1429"
      const orderNumber = order.order_number || order.external_order_id;
      
      const shippingData = await getShippingCostForOrder(
        shippoConfig,
        order.external_order_id,
        orderNumber
      );
      
      if (shippingData && (shippingData.outboundCost > 0 || shippingData.returnCost > 0)) {
        // Calculate shipping profit
        const customerPaid = order.total_shipping || 0;
        const shippingProfit = customerPaid > shippingData.outboundCost 
          ? customerPaid - shippingData.outboundCost 
          : 0;
        
        // Combine tracking numbers
        const allTrackingNumbers = [
          ...(shippingData.outboundTrackingNumbers || []),
          ...(shippingData.returnTrackingNumbers || [])
        ];
        
        await updateOrderShippingCost(
          order.id,
          shippingData.outboundCost,
          shippingProfit,
          credentialId,
          allTrackingNumbers.length > 0 ? allTrackingNumbers : null,
          shippingData.returnCost || null
        );
        
        updated++;
        console.log(`   ✅ Order ${order.order_number || order.external_order_id}: $${shippingData.outboundCost.toFixed(2)} shipping`);
      } else {
        notFound++;
      }
      
      // Progress
      if ((i + 1) % 50 === 0) {
        console.log(`   Progress: ${i + 1}/${orders.length} (${updated} updated, ${notFound} not found)`);
      }
      
      // Rate limiting - Shippo has limits
      await new Promise(resolve => setTimeout(resolve, 200));
      
    } catch (error) {
      errors++;
      console.log(`   ❌ Order ${order.order_number || order.external_order_id}: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
  
  // Final summary
  console.log('\n' + '='.repeat(60));
  console.log('✅ Shippo Sync Complete!');
  console.log(`   Orders processed: ${orders.length}`);
  console.log(`   Updated: ${updated}`);
  console.log(`   Not found in Shippo: ${notFound}`);
  console.log(`   Errors: ${errors}`);
  
  // Verify final state
  const finalStats = await query<{
    total_orders: string;
    orders_with_shipping: string;
    total_shipping_cost: string;
    total_shipping_profit: string;
  }>(`
    SELECT 
      COUNT(*)::text as total_orders,
      COUNT(CASE WHEN shipping_cost_actual IS NOT NULL AND shipping_cost_actual > 0 THEN 1 END)::text as orders_with_shipping,
      COALESCE(SUM(shipping_cost_actual), 0)::text as total_shipping_cost,
      COALESCE(SUM(shipping_profit), 0)::text as total_shipping_profit
    FROM orders o
    JOIN stores s ON s.id = o.store_id
    WHERE s.platform = 'shopify'
  `);
  
  console.log('\n📊 Shopify Shipping Summary:');
  console.log(`   Orders with shipping cost: ${finalStats[0].orders_with_shipping}/${finalStats[0].total_orders}`);
  console.log(`   Total shipping cost: $${parseFloat(finalStats[0].total_shipping_cost).toFixed(2)}`);
  console.log(`   Total shipping profit: $${parseFloat(finalStats[0].total_shipping_profit).toFixed(2)}`);
  
  process.exit(0);
}

syncShippo().catch(err => {
  console.error('❌ Sync failed:', err);
  process.exit(1);
});

