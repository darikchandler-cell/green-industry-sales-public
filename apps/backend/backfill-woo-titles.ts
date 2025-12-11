/**
 * Backfill SKU Titles from WooCommerce Products
 * 
 * Fetches all products from bigirrigation.com WooCommerce store
 * and updates sku_catalog.title for SKUs that currently have NULL titles.
 * 
 * Usage: npx tsx backfill-woo-titles.ts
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

interface WooCommerceProduct {
  id: number;
  name: string;
  sku: string;
  type: string;
  variations?: number[];
}

interface WooCommerceVariation {
  id: number;
  sku: string;
  attributes: Array<{
    name: string;
    option: string;
  }>;
}

// Target only the Big Irrigation US store
const TARGET_STORE_CODE = 'big-irrigation';

async function fetchWooProducts(
  baseUrl: string,
  consumerKey: string,
  consumerSecret: string
): Promise<WooCommerceProduct[]> {
  const allProducts: WooCommerceProduct[] = [];
  let page = 1;
  const perPage = 100;
  
  console.log('📦 Fetching products from WooCommerce...');
  
  const auth = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64');
  
  while (true) {
    const url = new URL(`${baseUrl}/wp-json/wc/v3/products`);
    url.searchParams.set('page', page.toString());
    url.searchParams.set('per_page', perPage.toString());
    url.searchParams.set('status', 'publish');
    
    const response = await fetch(url.toString(), {
      headers: {
        'Authorization': `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
    });
    
    if (response.status === 429) {
      const retryAfter = response.headers.get('Retry-After');
      const waitTime = retryAfter ? parseInt(retryAfter) * 1000 : 60000;
      console.log(`   ⏳ Rate limited, waiting ${waitTime / 1000}s...`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
      continue;
    }
    
    if (!response.ok) {
      throw new Error(`WooCommerce API error: ${response.status} ${await response.text()}`);
    }
    
    const products = await response.json() as WooCommerceProduct[];
    
    if (products.length === 0) {
      break;
    }
    
    allProducts.push(...products);
    console.log(`   Fetched ${allProducts.length} products...`);
    
    if (products.length < perPage) {
      break;
    }
    
    page++;
    // Small delay to respect rate limits
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  
  return allProducts;
}

async function fetchProductVariations(
  baseUrl: string,
  consumerKey: string,
  consumerSecret: string,
  productId: number
): Promise<WooCommerceVariation[]> {
  const allVariations: WooCommerceVariation[] = [];
  let page = 1;
  const perPage = 100;
  
  const auth = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64');
  
  while (true) {
    const url = new URL(`${baseUrl}/wp-json/wc/v3/products/${productId}/variations`);
    url.searchParams.set('page', page.toString());
    url.searchParams.set('per_page', perPage.toString());
    
    const response = await fetch(url.toString(), {
      headers: {
        'Authorization': `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
    });
    
    if (response.status === 429) {
      const retryAfter = response.headers.get('Retry-After');
      const waitTime = retryAfter ? parseInt(retryAfter) * 1000 : 60000;
      await new Promise(resolve => setTimeout(resolve, waitTime));
      continue;
    }
    
    if (!response.ok) {
      // Skip products we can't fetch variations for
      console.log(`   ⚠️  Could not fetch variations for product ${productId}: ${response.status}`);
      break;
    }
    
    const variations = await response.json() as WooCommerceVariation[];
    
    if (variations.length === 0) {
      break;
    }
    
    allVariations.push(...variations);
    
    if (variations.length < perPage) {
      break;
    }
    
    page++;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  
  return allVariations;
}

async function main() {
  console.log('\n🔄 WooCommerce Product Title Backfill\n');
  console.log('='.repeat(60));
  console.log(`Target store: ${TARGET_STORE_CODE} (bigirrigation.com)\n`);
  
  initDatabase(process.env.NEON_DATABASE_URL!);
  
  // Load WooCommerce credentials from database
  const credentials = await loadCredentialsFromDB();
  const wooStores = credentials.wooStores || [];
  
  // Find the target store
  const targetStore = wooStores.find(s => s.code === TARGET_STORE_CODE);
  
  if (!targetStore) {
    console.log(`❌ Store "${TARGET_STORE_CODE}" not found in credentials`);
    console.log('   Available stores:', wooStores.map(s => s.code).join(', '));
    process.exit(1);
  }
  
  console.log(`📋 Found store: ${targetStore.name}`);
  console.log(`   Base URL: ${targetStore.baseUrl}\n`);
  
  // Fetch all products
  const products = await fetchWooProducts(
    targetStore.baseUrl,
    targetStore.consumerKey,
    targetStore.consumerSecret
  );
  
  console.log(`\n📊 Found ${products.length} products\n`);
  
  // Build SKU -> Title map
  const skuTitleMap = new Map<string, string>();
  
  // Process simple products
  for (const product of products) {
    if (product.sku && product.name) {
      const normalizedSku = normalizeSku(product.sku);
      if (normalizedSku) {
        skuTitleMap.set(normalizedSku, product.name);
      }
    }
  }
  
  // Process variable products (fetch variations)
  const variableProducts = products.filter(p => p.type === 'variable' && p.variations && p.variations.length > 0);
  console.log(`   Fetching variations for ${variableProducts.length} variable products...`);
  
  let variationsProcessed = 0;
  for (const product of variableProducts) {
    const variations = await fetchProductVariations(
      targetStore.baseUrl,
      targetStore.consumerKey,
      targetStore.consumerSecret,
      product.id
    );
    
    for (const variation of variations) {
      if (variation.sku) {
        const normalizedSku = normalizeSku(variation.sku);
        if (normalizedSku) {
          // Build variation title from parent product name + attributes
          let variantTitle = product.name;
          if (variation.attributes && variation.attributes.length > 0) {
            const attrStr = variation.attributes.map(a => a.option).join(' / ');
            variantTitle = `${product.name} - ${attrStr}`;
          }
          skuTitleMap.set(normalizedSku, variantTitle);
          variationsProcessed++;
        }
      }
    }
    
    // Log progress every 10 products
    if (variableProducts.indexOf(product) % 10 === 0) {
      console.log(`   Processed ${variableProducts.indexOf(product) + 1}/${variableProducts.length} variable products...`);
    }
  }
  
  console.log(`\n📋 Total SKU-Title mappings: ${skuTitleMap.size}`);
  console.log(`   Simple products: ${products.filter(p => p.type !== 'variable' && p.sku).length}`);
  console.log(`   Variations: ${variationsProcessed}\n`);
  
  // Update sku_catalog for SKUs with NULL titles
  console.log('📝 Updating sku_catalog titles...\n');
  
  let titlesUpdated = 0;
  let skusNotFound = 0;
  let skusAlreadyHaveTitle = 0;
  
  for (const [normalizedSku, title] of skuTitleMap) {
    try {
      // Check if SKU exists and needs title update
      const existing = await query<{ normalized_sku: string; title: string | null }>(
        `SELECT normalized_sku, title FROM sku_catalog WHERE normalized_sku = $1`,
        [normalizedSku]
      );
      
      if (existing.length === 0) {
        skusNotFound++;
        continue;
      }
      
      if (existing[0].title) {
        skusAlreadyHaveTitle++;
        continue;
      }
      
      // Update title
      await query(
        `UPDATE sku_catalog SET title = $1, updated_at = NOW() WHERE normalized_sku = $2`,
        [title, normalizedSku]
      );
      
      titlesUpdated++;
      
      if (titlesUpdated % 50 === 0) {
        console.log(`   Updated ${titlesUpdated} titles...`);
      }
    } catch (err) {
      console.log(`   ⚠️  Error updating ${normalizedSku}: ${err instanceof Error ? err.message : 'Unknown'}`);
    }
  }
  
  console.log('\n' + '='.repeat(60));
  console.log('📊 Summary:');
  console.log(`   SKU-Title mappings from WooCommerce: ${skuTitleMap.size}`);
  console.log(`   Titles updated: ${titlesUpdated}`);
  console.log(`   SKUs already had titles: ${skusAlreadyHaveTitle}`);
  console.log(`   SKUs not found in catalog: ${skusNotFound}`);
  
  // Show sample of remaining SKUs without titles
  const remainingWithoutTitle = await query<{ normalized_sku: string; raw_example_sku: string }>(
    `SELECT normalized_sku, raw_example_sku 
     FROM sku_catalog 
     WHERE title IS NULL 
     ORDER BY normalized_sku 
     LIMIT 10`
  );
  
  if (remainingWithoutTitle.length > 0) {
    console.log(`\n📋 Sample SKUs still without titles (${remainingWithoutTitle.length} shown):`);
    for (const row of remainingWithoutTitle) {
      console.log(`   ${row.normalized_sku} (raw: ${row.raw_example_sku})`);
    }
  }
  
  console.log('\n✅ Done!\n');
  process.exit(0);
}

main().catch(err => {
  console.error('❌ Error:', err);
  process.exit(1);
});

