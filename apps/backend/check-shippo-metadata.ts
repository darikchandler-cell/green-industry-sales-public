/**
 * Check Shippo transaction metadata format
 */
import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, '../web/.env.local') });
config({ path: resolve(__dirname, '.env') });

import { initDatabase, query } from './src/db.js';
import { decryptCredentials } from './src/utils/encryption.js';

async function check() {
  initDatabase(process.env.NEON_DATABASE_URL!);
  
  // Get Shippo credentials
  const creds = await query<any>(`
    SELECT id, name, encrypted_data
    FROM credentials
    WHERE provider_type = 'shippo' AND is_active = true
    LIMIT 1
  `);

  console.log('\n📋 Shippo API Check\n');
  
  if (creds.length === 0) {
    console.log('❌ No Shippo credentials found');
    process.exit(1);
  }
  
  const decrypted = await decryptCredentials(creds[0].encrypted_data);
  const apiKey = decrypted.apiKey as string;
  
  console.log(`Using credential: ${creds[0].name}\n`);
  
  // Fetch transactions to see metadata format
  console.log('📦 Recent Shippo Transactions (showing metadata format):');
  console.log('='.repeat(70));
  
  const response = await fetch('https://api.goshippo.com/transactions/?results=20', {
    headers: {
      'Authorization': `ShippoToken ${apiKey}`,
      'Content-Type': 'application/json',
    },
  });
  
  if (!response.ok) {
    console.log(`❌ Shippo API error: ${response.status}`);
    process.exit(1);
  }
  
  const data = await response.json() as any;
  console.log(`Found ${data.results?.length || 0} transactions\n`);
  
  // Group by metadata format
  const metadataFormats = new Map<string, any[]>();
  
  data.results?.forEach((t: any) => {
    const metadata = t.metadata;
    let format = 'null';
    
    if (typeof metadata === 'string') {
      // Check pattern
      if (metadata.match(/^Order \d+/i)) {
        format = 'Order NNNN';
      } else if (metadata.match(/^\d+$/)) {
        format = 'NNNN (numeric only)';
      } else if (metadata.match(/^#/)) {
        format = '#PREFIX...';
      } else {
        format = 'Other string';
      }
    } else if (metadata && typeof metadata === 'object') {
      format = 'JSON object';
    }
    
    if (!metadataFormats.has(format)) {
      metadataFormats.set(format, []);
    }
    metadataFormats.get(format)!.push(t);
  });
  
  console.log('📊 Metadata Formats Found:');
  metadataFormats.forEach((transactions, format) => {
    console.log(`\n  Format: "${format}" (${transactions.length} transactions)`);
    transactions.slice(0, 3).forEach((t: any, i: number) => {
      console.log(`    ${i+1}. metadata: ${JSON.stringify(t.metadata)}`);
      console.log(`       tracking: ${t.tracking_number || 'none'}`);
      console.log(`       status: ${t.status}`);
    });
    if (transactions.length > 3) {
      console.log(`    ... and ${transactions.length - 3} more`);
    }
  });
  
  // Now check what a WooCommerce order that HAS shipping looks like
  console.log('\n' + '='.repeat(70));
  console.log('📦 WooCommerce Orders WITH Shipping Data (for comparison):');
  
  const wooOrders = await query<any>(`
    SELECT o.id, o.external_order_id, o.order_number, o.shipping_cost_actual,
           s.name as store_name, s.platform
    FROM orders o
    JOIN stores s ON o.store_id = s.id
    WHERE s.platform = 'woocommerce'
      AND o.shipping_cost_actual IS NOT NULL
      AND o.shipping_cost_actual > 0
    ORDER BY o.placed_at DESC
    LIMIT 5
  `);
  
  if (wooOrders.length > 0) {
    console.log('\nWooCommerce order IDs that successfully matched Shippo:');
    wooOrders.forEach((o: any, i: number) => {
      console.log(`  ${i+1}. external_order_id: ${o.external_order_id}`);
      console.log(`     order_number: ${o.order_number}`);
      console.log(`     shipping_cost: $${o.shipping_cost_actual}`);
    });
  } else {
    console.log('  No WooCommerce orders with shipping data found');
  }
  
  // Show Shopify order format for comparison
  console.log('\n' + '='.repeat(70));
  console.log('📦 Shopify Order IDs (for comparison):');
  
  const shopifyOrders = await query<any>(`
    SELECT external_order_id, order_number
    FROM orders o
    JOIN stores s ON o.store_id = s.id
    WHERE s.platform = 'shopify'
    ORDER BY o.placed_at DESC
    LIMIT 5
  `);
  
  shopifyOrders.forEach((o: any, i: number) => {
    console.log(`  ${i+1}. external_order_id: ${o.external_order_id}`);
    console.log(`     order_number: ${o.order_number}`);
  });
  
  console.log('\n' + '='.repeat(70));
  console.log('\n💡 ANALYSIS:');
  console.log('  Shippo metadata format needs to match either:');
  console.log('  - external_order_id (Shopify numeric ID)');
  console.log('  - order_number (e.g., #LD1429)');
  console.log('  - Or some other format in Shippo\'s metadata field');
  
  process.exit(0);
}

check().catch(err => {
  console.error('❌ Check failed:', err);
  process.exit(1);
});

