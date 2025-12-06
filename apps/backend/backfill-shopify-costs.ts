/**
 * Backfill COGS from Shopify Product Costs
 * 
 * Fetches product variants from Shopify and extracts the "cost per item" field
 * to populate the sku_pricing table.
 */
import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, '../web/.env.local') });
config({ path: resolve(__dirname, '.env') });

import { initDatabase, query } from './src/db.js';
import { loadCredentialsFromDB } from './src/utils/loadCredentialsFromDB.js';
import { normalizeSku } from './src/skuNormalization.js';

interface ShopifyProduct {
  id: number;
  title: string;
  variants: Array<{
    id: number;
    sku: string;
    price: string;
    inventory_item_id: number;
    title: string;
  }>;
}

interface ShopifyInventoryItem {
  id: number;
  sku: string;
  cost: string | null;
}

async function fetchShopifyProducts(
  shopUrl: string,
  accessToken: string
): Promise<ShopifyProduct[]> {
  const allProducts: ShopifyProduct[] = [];
  let pageInfo: string | undefined;
  
  console.log('📦 Fetching products from Shopify...');
  
  do {
    const url = new URL(`https://${shopUrl}/admin/api/2024-01/products.json`);
    
    if (pageInfo) {
      url.searchParams.set('page_info', pageInfo);
    } else {
      url.searchParams.set('limit', '250');
    }
    
    const response = await fetch(url.toString(), {
      headers: {
        'X-Shopify-Access-Token': accessToken,
        'Content-Type': 'application/json',
      },
    });
    
    if (!response.ok) {
      throw new Error(`Shopify API error: ${response.status} ${await response.text()}`);
    }
    
    const data = await response.json() as { products: ShopifyProduct[] };
    allProducts.push(...data.products);
    
    // Check for pagination
    const linkHeader = response.headers.get('link');
    pageInfo = undefined;
    
    if (linkHeader) {
      const nextMatch = linkHeader.match(/<[^>]*page_info=([^>&>]+)[^>]*>;\s*rel="next"/);
      if (nextMatch) {
        pageInfo = nextMatch[1];
      }
    }
    
    console.log(`   Fetched ${allProducts.length} products...`);
    
  } while (pageInfo);
  
  return allProducts;
}

async function fetchInventoryItemCost(
  shopUrl: string,
  accessToken: string,
  inventoryItemId: number
): Promise<string | null> {
  const url = `https://${shopUrl}/admin/api/2024-01/inventory_items/${inventoryItemId}.json`;
  
  const response = await fetch(url, {
    headers: {
      'X-Shopify-Access-Token': accessToken,
      'Content-Type': 'application/json',
    },
  });
  
  if (!response.ok) {
    console.log(`   ⚠️  Failed to fetch inventory item ${inventoryItemId}: ${response.status}`);
    return null;
  }
  
  const data = await response.json() as { inventory_item: ShopifyInventoryItem };
  return data.inventory_item.cost;
}

async function fetchInventoryItemsBatch(
  shopUrl: string,
  accessToken: string,
  inventoryItemIds: number[]
): Promise<Map<number, string | null>> {
  const results = new Map<number, string | null>();
  
  // Shopify allows up to 100 IDs per request
  const batchSize = 100;
  
  for (let i = 0; i < inventoryItemIds.length; i += batchSize) {
    const batch = inventoryItemIds.slice(i, i + batchSize);
    const idsParam = batch.join(',');
    
    const url = `https://${shopUrl}/admin/api/2024-01/inventory_items.json?ids=${idsParam}`;
    
    const response = await fetch(url, {
      headers: {
        'X-Shopify-Access-Token': accessToken,
        'Content-Type': 'application/json',
      },
    });
    
    if (!response.ok) {
      console.log(`   ⚠️  Failed to fetch inventory items batch: ${response.status}`);
      continue;
    }
    
    const data = await response.json() as { inventory_items: ShopifyInventoryItem[] };
    
    for (const item of data.inventory_items) {
      results.set(item.id, item.cost);
    }
    
    // Small delay to respect rate limits
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  
  return results;
}

async function main() {
  console.log('\n🔄 Shopify Product Cost Backfill\n');
  console.log('='.repeat(60));
  
  initDatabase(process.env.NEON_DATABASE_URL!);
  
  // Load Shopify credentials from database
  const credentials = await loadCredentialsFromDB();
  const shopifyStores = credentials.shopifyStores || [];
  
  if (shopifyStores.length === 0) {
    console.log('❌ No Shopify stores configured');
    process.exit(1);
  }
  
  console.log(`\n📋 Found ${shopifyStores.length} Shopify store(s)\n`);
  
  let totalSkusProcessed = 0;
  let totalSkusWithCost = 0;
  let totalSkusInserted = 0;
  
  for (const store of shopifyStores) {
    console.log(`\n📦 Processing store: ${store.code}`);
    console.log('-'.repeat(40));
    
    // Fetch all products (store.shop contains the Shopify domain)
    const products = await fetchShopifyProducts(store.shop, store.accessToken);
    console.log(`   Found ${products.length} products`);
    
    // Collect all inventory item IDs
    const inventoryItemIds: number[] = [];
    const skuToInventoryItem = new Map<string, number>();
    const skuToVariantInfo = new Map<string, { title: string; price: string }>();
    
    for (const product of products) {
      for (const variant of product.variants) {
        if (variant.sku && variant.inventory_item_id) {
          inventoryItemIds.push(variant.inventory_item_id);
          skuToInventoryItem.set(variant.sku, variant.inventory_item_id);
          skuToVariantInfo.set(variant.sku, {
            title: `${product.title}${variant.title !== 'Default Title' ? ` - ${variant.title}` : ''}`,
            price: variant.price,
          });
        }
      }
    }
    
    console.log(`   Found ${inventoryItemIds.length} variants with SKUs`);
    
    // Fetch costs in batches
    console.log('   Fetching inventory costs...');
    const inventoryCosts = await fetchInventoryItemsBatch(
      store.shop,
      store.accessToken,
      inventoryItemIds
    );
    
    // Process each SKU
    const skusWithCost: Array<{
      sku: string;
      normalizedSku: string;
      cost: number;
      title: string;
      price: number;
    }> = [];
    
    for (const [sku, inventoryItemId] of skuToInventoryItem) {
      totalSkusProcessed++;
      
      const costStr = inventoryCosts.get(inventoryItemId);
      if (costStr && parseFloat(costStr) > 0) {
        const cost = parseFloat(costStr);
        const normalizedSku = normalizeSku(sku) || sku;
        const variantInfo = skuToVariantInfo.get(sku);
        
        skusWithCost.push({
          sku,
          normalizedSku,
          cost,
          title: variantInfo?.title || '',
          price: parseFloat(variantInfo?.price || '0'),
        });
        
        totalSkusWithCost++;
      }
    }
    
    console.log(`   SKUs with cost data: ${skusWithCost.length}/${inventoryItemIds.length}`);
    
    // Insert into sku_pricing table
    console.log('   Inserting into sku_pricing...');
    
    for (const item of skusWithCost) {
      try {
        // First ensure the SKU catalog entry exists
        await query(`
          INSERT INTO sku_catalog (normalized_sku, raw_example_sku, title)
          VALUES ($1, $2, $3)
          ON CONFLICT (normalized_sku) DO UPDATE SET
            title = COALESCE(sku_catalog.title, EXCLUDED.title),
            updated_at = NOW()
        `, [item.normalizedSku, item.sku, item.title]);
        
        // Insert into sku_pricing
        await query(`
          INSERT INTO sku_pricing (normalized_sku, vendor, cogs_price, effective_date)
          VALUES ($1, $2, $3, NOW())
          ON CONFLICT (normalized_sku, vendor) DO UPDATE SET
            cogs_price = EXCLUDED.cogs_price,
            effective_date = NOW()
        `, [item.normalizedSku, 'Shopify', item.cost]);
        
        totalSkusInserted++;
      } catch (err) {
        console.log(`   ⚠️  Failed to insert ${item.sku}: ${err instanceof Error ? err.message : 'Unknown'}`);
      }
    }
    
    console.log(`   ✅ Inserted ${skusWithCost.length} SKU costs`);
  }
  
  console.log('\n' + '='.repeat(60));
  console.log('📊 Summary:');
  console.log(`   Total SKUs processed: ${totalSkusProcessed}`);
  console.log(`   SKUs with cost data: ${totalSkusWithCost}`);
  console.log(`   SKUs inserted/updated: ${totalSkusInserted}`);
  
  // Check how many missing SKUs now have COGS
  const stillMissing = await query<{ count: string }>(`
    SELECT COUNT(DISTINCT oi.normalized_sku)::text as count
    FROM order_items oi
    JOIN orders o ON oi.order_id = o.id
    JOIN stores s ON o.store_id = s.id
    WHERE s.platform = 'shopify'
      AND oi.cogs_per_unit IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM sku_pricing sp 
        WHERE sp.normalized_sku = oi.normalized_sku
      )
  `);
  
  console.log(`   SKUs still missing COGS: ${stillMissing[0].count}`);
  
  console.log('\n✅ Done!\n');
  process.exit(0);
}

main().catch(err => {
  console.error('❌ Error:', err);
  process.exit(1);
});

