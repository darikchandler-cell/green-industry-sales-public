/**
 * Check All COGS Tables and Match Missing SKUs
 */
import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, '../web/.env.local') });
config({ path: resolve(__dirname, '.env') });

import { initDatabase, query } from './src/db.js';

async function check() {
  initDatabase(process.env.NEON_DATABASE_URL!);
  
  console.log('📊 Checking All COGS Data Tables\n');
  console.log('='.repeat(70));
  
  // Check sku_lowest_cogs table structure and data
  console.log('\n📋 sku_lowest_cogs table:');
  try {
    const lowestCogs = await query<{ count: string }>(`SELECT COUNT(*)::text as count FROM sku_lowest_cogs`);
    console.log(`   Entries: ${lowestCogs[0].count}`);
    
    const sampleLowest = await query<any>(`SELECT * FROM sku_lowest_cogs LIMIT 3`);
    if (sampleLowest.length > 0) {
      console.log('   Columns:', Object.keys(sampleLowest[0]).join(', '));
      console.log('   Sample data:');
      sampleLowest.forEach((row: any) => {
        console.log(`     ${JSON.stringify(row)}`);
      });
    }
  } catch (e) {
    console.log(`   Error: ${e instanceof Error ? e.message : 'Unknown'}`);
  }
  
  // Check sku_current_price table
  console.log('\n📋 sku_current_price table:');
  try {
    const currentPrice = await query<{ count: string }>(`SELECT COUNT(*)::text as count FROM sku_current_price`);
    console.log(`   Entries: ${currentPrice[0].count}`);
    
    const sampleCurrent = await query<any>(`SELECT * FROM sku_current_price LIMIT 3`);
    if (sampleCurrent.length > 0) {
      console.log('   Columns:', Object.keys(sampleCurrent[0]).join(', '));
    }
  } catch (e) {
    console.log(`   Error: ${e instanceof Error ? e.message : 'Unknown'}`);
  }
  
  // Check sku_price_history table
  console.log('\n📋 sku_price_history table:');
  try {
    const priceHistory = await query<{ count: string }>(`SELECT COUNT(*)::text as count FROM sku_price_history`);
    console.log(`   Entries: ${priceHistory[0].count}`);
    
    const sampleHistory = await query<any>(`SELECT * FROM sku_price_history LIMIT 3`);
    if (sampleHistory.length > 0) {
      console.log('   Columns:', Object.keys(sampleHistory[0]).join(', '));
    }
  } catch (e) {
    console.log(`   Error: ${e instanceof Error ? e.message : 'Unknown'}`);
  }
  
  // Get the missing SKUs from Shopify
  console.log('\n' + '='.repeat(70));
  console.log('📋 Checking if missing SKUs exist in COGS tables:');
  
  const missingSKUs = [
    'NR9LEDLSAB', 'JSLEDTABZ', '8ZULWC', '16ZULWC', '069289',
    '250016E11', '6ZULWCPROBLI', 'REDWOODPLG4BR18BRBLKSTEMNL', 'BCB065TZMR16BAB', '122LV500'
  ];
  
  for (const sku of missingSKUs) {
    // Check in sku_pricing
    const inPricing = await query<{ count: string, cogs: string | null }>(`
      SELECT COUNT(*)::text as count, MAX(cogs_price)::text as cogs 
      FROM sku_pricing WHERE normalized_sku = $1
    `, [sku]);
    
    // Check in sku_lowest_cogs
    let inLowest = { count: '0', cogs: null as string | null };
    try {
      const result = await query<{ count: string, cogs: string | null }>(`
        SELECT COUNT(*)::text as count, MAX(lowest_cogs)::text as cogs 
        FROM sku_lowest_cogs WHERE normalized_sku = $1
      `, [sku]);
      inLowest = result[0];
    } catch (e) {
      // Table might have different structure
    }
    
    const pricingCount = parseInt(inPricing[0].count);
    const lowestCount = parseInt(inLowest.count);
    
    if (pricingCount > 0 || lowestCount > 0) {
      console.log(`   ✅ ${sku}: Found in ${pricingCount > 0 ? 'sku_pricing' : ''} ${lowestCount > 0 ? 'sku_lowest_cogs' : ''}`);
      if (inPricing[0].cogs) console.log(`      sku_pricing COGS: $${inPricing[0].cogs}`);
      if (inLowest.cogs) console.log(`      sku_lowest_cogs: $${inLowest.cogs}`);
    } else {
      console.log(`   ❌ ${sku}: NOT FOUND in any COGS table`);
    }
  }
  
  // Check the get_lowest_cogs_for_sku function
  console.log('\n' + '='.repeat(70));
  console.log('📋 Testing get_lowest_cogs_for_sku function:');
  
  for (const sku of missingSKUs.slice(0, 3)) {
    try {
      const result = await query<{ cogs: string }>(`
        SELECT get_lowest_cogs_for_sku($1, NOW())::text as cogs
      `, [sku]);
      const cogs = parseFloat(result[0].cogs || '0');
      if (cogs > 0) {
        console.log(`   ✅ ${sku}: $${cogs.toFixed(2)}`);
      } else {
        console.log(`   ❌ ${sku}: Returns 0`);
      }
    } catch (e) {
      console.log(`   ❌ ${sku}: Error - ${e instanceof Error ? e.message : 'Unknown'}`);
    }
  }
  
  console.log('\n' + '='.repeat(70));
  
  process.exit(0);
}

check().catch(err => {
  console.error('❌ Check failed:', err);
  process.exit(1);
});

