import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, '../web/.env.local') });
config({ path: resolve(__dirname, '.env') });
import { initDatabase, query } from './src/db.js';

initDatabase(process.env.NEON_DATABASE_URL!);

const result = await query<any>(`
  SELECT o.order_number, o.shipping_cost_actual, o.shipping_profit, 
         o.total_shipping, o.placed_at
  FROM orders o
  JOIN stores s ON o.store_id = s.id
  WHERE s.platform = 'shopify' AND o.shipping_cost_actual IS NOT NULL
  ORDER BY o.placed_at DESC
`);

console.log('\n📦 Shopify orders WITH shipping cost from Shippo:\n');
result.forEach((r: any) => {
  console.log(`  ${r.order_number}:`);
  console.log(`    Date: ${new Date(r.placed_at).toLocaleDateString()}`);
  console.log(`    Customer paid: $${r.total_shipping || 0}`);
  console.log(`    Actual cost: $${r.shipping_cost_actual}`);
  console.log(`    Profit: $${r.shipping_profit || 0}`);
  console.log('');
});
console.log(`Total: ${result.length} orders with Shippo data\n`);

process.exit(0);

