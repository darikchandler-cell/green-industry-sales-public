/**
 * Search Shippo transactions for Shopify order patterns
 */
import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, '../web/.env.local') });
config({ path: resolve(__dirname, '.env') });

import { initDatabase, query } from './src/db.js';
import { decryptCredentials } from './src/utils/encryption.js';

async function search() {
  initDatabase(process.env.NEON_DATABASE_URL!);
  
  // Get Shippo credentials
  const creds = await query<any>(`
    SELECT id, name, encrypted_data
    FROM credentials
    WHERE provider_type = 'shippo' AND is_active = true
    LIMIT 1
  `);

  if (creds.length === 0) {
    console.log('❌ No Shippo credentials found');
    process.exit(1);
  }
  
  const decrypted = await decryptCredentials(creds[0].encrypted_data);
  const apiKey = decrypted.apiKey as string;
  
  console.log('\n🔍 Searching Shippo for Shopify Orders\n');
  console.log('='.repeat(70));
  
  // Get some Shopify order numbers to search for
  const shopifyOrders = await query<any>(`
    SELECT external_order_id, order_number
    FROM orders o
    JOIN stores s ON o.store_id = s.id
    WHERE s.platform = 'shopify'
    ORDER BY o.placed_at DESC
    LIMIT 20
  `);
  
  console.log('\n📋 Shopify Orders to search for:');
  shopifyOrders.slice(0, 5).forEach((o: any) => {
    console.log(`  - order_number: ${o.order_number}, external_id: ${o.external_order_id}`);
  });
  
  // Fetch more Shippo transactions and search for patterns
  console.log('\n\n🔍 Fetching Shippo transactions (up to 200)...\n');
  
  const allTransactions: any[] = [];
  let nextUrl = 'https://api.goshippo.com/transactions/?results=100';
  let pageCount = 0;
  
  while (nextUrl && pageCount < 2) {
    const response = await fetch(nextUrl, {
      headers: {
        'Authorization': `ShippoToken ${apiKey}`,
        'Content-Type': 'application/json',
      },
    });
    
    if (!response.ok) {
      console.log(`❌ Shippo API error: ${response.status}`);
      break;
    }
    
    const data = await response.json() as any;
    allTransactions.push(...(data.results || []));
    nextUrl = data.next;
    pageCount++;
  }
  
  console.log(`Found ${allTransactions.length} total transactions\n`);
  
  // Look for any patterns that might match Shopify
  const shopifyPatterns: any[] = [];
  const ldPattern = /LD\d+/i;
  const shopifyIdPattern = /\d{13,}/; // Long numeric IDs like Shopify's
  
  allTransactions.forEach((t: any) => {
    const metadata = String(t.metadata || '');
    
    // Check for "LD" pattern (Shopify order prefix)
    if (ldPattern.test(metadata)) {
      shopifyPatterns.push({ type: 'LD pattern', transaction: t });
    }
    
    // Check for long numeric IDs
    if (shopifyIdPattern.test(metadata)) {
      const match = metadata.match(shopifyIdPattern);
      if (match) {
        // Verify it's not Amazon/Walmart pattern
        if (!metadata.includes('-') && match[0].length >= 13) {
          shopifyPatterns.push({ type: 'Long ID', transaction: t });
        }
      }
    }
  });
  
  console.log('='.repeat(70));
  console.log(`📋 Transactions matching Shopify patterns: ${shopifyPatterns.length}\n`);
  
  if (shopifyPatterns.length > 0) {
    shopifyPatterns.slice(0, 10).forEach((p: any, i: number) => {
      console.log(`  ${i+1}. [${p.type}]`);
      console.log(`     metadata: ${p.transaction.metadata}`);
      console.log(`     tracking: ${p.transaction.tracking_number || 'none'}`);
      console.log(`     status: ${p.transaction.status}`);
      console.log(`     created: ${p.transaction.created_at || p.transaction.object_created}`);
      console.log('');
    });
  } else {
    console.log('  ❌ No transactions found matching Shopify patterns (LD prefix or long IDs)');
  }
  
  // Try direct search for specific Shopify order patterns
  console.log('\n' + '='.repeat(70));
  console.log('🔍 Direct search for Shopify order patterns:\n');
  
  // Try different search patterns
  const searchPatterns = [
    'LD1429',
    'Order LD',
    '#LD',
    shopifyOrders[0]?.external_order_id,
  ].filter(Boolean);
  
  for (const pattern of searchPatterns) {
    try {
      const searchUrl = `https://api.goshippo.com/transactions/?metadata=${encodeURIComponent(pattern)}`;
      const response = await fetch(searchUrl, {
        headers: {
          'Authorization': `ShippoToken ${apiKey}`,
          'Content-Type': 'application/json',
        },
      });
      
      if (response.ok) {
        const data = await response.json() as any;
        console.log(`  Pattern "${pattern}": ${data.results?.length || 0} results`);
        if (data.results?.length > 0) {
          data.results.slice(0, 2).forEach((t: any) => {
            console.log(`    - metadata: ${t.metadata}`);
          });
        }
      }
    } catch (e) {
      console.log(`  Pattern "${pattern}": Error`);
    }
  }
  
  // Show unique metadata patterns from all transactions
  console.log('\n' + '='.repeat(70));
  console.log('📊 All unique metadata patterns in Shippo:\n');
  
  const patterns = new Map<string, number>();
  allTransactions.forEach((t: any) => {
    const metadata = String(t.metadata || 'null');
    let pattern: string;
    
    if (metadata === 'null') {
      pattern = 'null';
    } else if (metadata.match(/Order \d{3}-\d{7}-\d{7}/)) {
      pattern = 'Order XXX-XXXXXXX-XXXXXXX (Amazon)';
    } else if (metadata.match(/Order \d{15}/)) {
      pattern = 'Order XXXXXXXXXXXXXXX (Walmart)';
    } else if (metadata.match(/Order \d{4,6}$/)) {
      pattern = 'Order NNNNN (WooCommerce)';
    } else if (metadata.match(/LD\d+/i)) {
      pattern = 'Order LDxxxx (Shopify?)';
    } else {
      pattern = `Other: ${metadata.substring(0, 40)}...`;
    }
    
    patterns.set(pattern, (patterns.get(pattern) || 0) + 1);
  });
  
  // Sort by count
  [...patterns.entries()]
    .sort((a, b) => b[1] - a[1])
    .forEach(([pattern, count]) => {
      console.log(`  ${count.toString().padStart(4)} × ${pattern}`);
    });
  
  // Check if tracking numbers from Shopify orders exist in Shippo
  console.log('\n' + '='.repeat(70));
  console.log('🔍 Checking if Shopify orders have tracking numbers in DB:\n');
  
  const shopifyWithTracking = await query<any>(`
    SELECT o.order_number, ot.tracking_number, ot.carrier, ot.label_type
    FROM orders o
    JOIN stores s ON o.store_id = s.id
    LEFT JOIN order_tracking_numbers ot ON ot.order_id = o.id
    WHERE s.platform = 'shopify'
      AND ot.tracking_number IS NOT NULL
    ORDER BY o.placed_at DESC
    LIMIT 10
  `);
  
  if (shopifyWithTracking.length > 0) {
    console.log('  Shopify orders with tracking:');
    shopifyWithTracking.forEach((o: any) => {
      console.log(`    - ${o.order_number}: ${o.tracking_number} (${o.carrier || 'unknown carrier'})`);
    });
  } else {
    console.log('  ❌ No Shopify orders have tracking numbers stored');
  }
  
  process.exit(0);
}

search().catch(err => {
  console.error('❌ Search failed:', err);
  process.exit(1);
});

