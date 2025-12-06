/**
 * Check what product data is available from Shopify
 */
import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, '../web/.env.local') });
config({ path: resolve(__dirname, '.env') });

import { initDatabase, query } from './src/db.js';
import { loadCredentialsFromDB } from './src/utils/loadCredentialsFromDB.js';

async function check() {
  initDatabase(process.env.NEON_DATABASE_URL!);
  
  const credentials = await loadCredentialsFromDB();
  const store = credentials.shopifyStores[0];
  
  if (!store) {
    console.log('No Shopify store found');
    process.exit(1);
  }
  
  console.log(`\n📦 Checking Shopify Product Data for: ${store.name}\n`);
  
  // Fetch a single product to see all available fields
  const url = `https://${store.shop}/admin/api/2024-01/products.json?limit=1`;
  
  const response = await fetch(url, {
    headers: {
      'X-Shopify-Access-Token': store.accessToken,
      'Content-Type': 'application/json',
    },
  });
  
  if (!response.ok) {
    console.log(`Error: ${response.status}`);
    process.exit(1);
  }
  
  const data = await response.json() as any;
  const product = data.products[0];
  
  console.log('📋 Product fields available:');
  console.log(JSON.stringify(product, null, 2));
  
  console.log('\n📋 Variant fields:');
  if (product.variants?.[0]) {
    console.log(Object.keys(product.variants[0]).join(', '));
  }
  
  // Check what access scopes the token has
  console.log('\n🔑 Checking access scopes...');
  const scopeUrl = `https://${store.shop}/admin/oauth/access_scopes.json`;
  const scopeResponse = await fetch(scopeUrl, {
    headers: {
      'X-Shopify-Access-Token': store.accessToken,
      'Content-Type': 'application/json',
    },
  });
  
  if (scopeResponse.ok) {
    const scopeData = await scopeResponse.json() as any;
    console.log('Access scopes:', scopeData.access_scopes?.map((s: any) => s.handle).join(', '));
  } else {
    console.log(`Could not check scopes: ${scopeResponse.status}`);
  }
  
  process.exit(0);
}

check().catch(console.error);

