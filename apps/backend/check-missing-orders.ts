import { config } from 'dotenv';
config({ path: '.env' });

import { initDatabase, query, getStoreByCode } from './src/db.js';
import { loadConfig } from './src/config.js';
import { loadCredentialsFromDB } from './src/utils/loadCredentialsFromDB.js';
import { getSyncCheckpoint } from './src/db.js';

async function checkMissingOrders() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);

  console.log('\n🔍 Checking for Missing Orders (12/7 - Now)\n');
  console.log('='.repeat(60));

  const credentials = await loadCredentialsFromDB();
  const dec7 = new Date('2024-12-07T00:00:00Z');
  const now = new Date();

  // Check each store
  const allStores = [
    ...credentials.wooStores.map(s => ({ ...s, platform: 'woocommerce' })),
    ...credentials.shopifyStores.map(s => ({ ...s, platform: 'shopify' })),
    ...credentials.amazonStores.map(s => ({ ...s, platform: 'amazon' })),
    ...credentials.walmartStores.map(s => ({ ...s, platform: 'walmart' })),
  ];

  for (const store of allStores) {
    const storeRecord = await getStoreByCode(store.platform, store.code);
    if (!storeRecord) {
      console.log(`⚠️  ${store.platform} ${store.code}: Store not found in database`);
      continue;
    }

    const checkpoint = await getSyncCheckpoint(storeRecord.id);
    
    // Get orders in database for this period
    const ordersInDb = await query<{ count: string; min_date: Date; max_date: Date }>(`
      SELECT 
        COUNT(*) as count,
        MIN(placed_at) as min_date,
        MAX(placed_at) as max_date
      FROM orders
      WHERE store_id = $1
        AND placed_at >= $2
        AND placed_at <= $3
    `, [storeRecord.id, dec7, now]);

    const count = parseInt(ordersInDb[0]?.count || '0');
    const minDate = ordersInDb[0]?.min_date;
    const maxDate = ordersInDb[0]?.max_date;

    console.log(`\n📦 ${store.platform.toUpperCase()} - ${store.code}`);
    console.log(`   Store: ${store.name}`);
    console.log(`   Checkpoint: ${checkpoint ? new Date(checkpoint).toLocaleString() : 'Never synced'}`);
    console.log(`   Orders in DB (12/7 - now): ${count}`);
    if (minDate) {
      console.log(`   Date range: ${new Date(minDate).toLocaleDateString()} to ${new Date(maxDate).toLocaleDateString()}`);
    }

    // Check for gaps
    if (checkpoint) {
      const checkpointDate = new Date(checkpoint);
      const daysSinceCheckpoint = Math.floor((now.getTime() - checkpointDate.getTime()) / (1000 * 60 * 60 * 24));
      
      if (daysSinceCheckpoint > 14) {
        console.log(`   ⚠️  WARNING: Checkpoint is ${daysSinceCheckpoint} days old!`);
        console.log(`   💡 Recommendation: Run historical sync to backfill missing data`);
      } else if (checkpointDate < dec7) {
        console.log(`   ⚠️  Checkpoint is before 12/7 - may have missed orders`);
        console.log(`   💡 Recommendation: Run historical sync from 12/7 to checkpoint date`);
      } else {
        console.log(`   ✅ Checkpoint is recent (${daysSinceCheckpoint} days ago)`);
      }
    } else {
      console.log(`   ⚠️  Never synced - all historical data missing`);
      console.log(`   💡 Recommendation: Run full historical sync`);
    }
  }

  console.log('\n' + '='.repeat(60));
  console.log('\n💡 To backfill missing orders, run:');
  console.log('   npm run sync:historical:all -- --years 0.5  # Last 6 months');
  console.log('   npm run sync:historical:all -- --years 1    # Last year\n');

  process.exit(0);
}

checkMissingOrders().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});






