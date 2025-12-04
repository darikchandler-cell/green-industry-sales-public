/**
 * Check Duplicate Stores - Debug script
 */

// Load .env file
if (process.env.NODE_ENV !== 'production') {
  try {
    const { config } = await import('dotenv');
    config({ path: '.env' });
  } catch {
    // dotenv not available, skip
  }
}

import { initDatabase, query } from '../db.js';
import { loadConfig } from '../config.js';
import { decryptCredentials } from '../utils/encryption.js';

async function main() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);

  console.log('\n=== Checking Stores 1, 5, 6 ===\n');

  // Get store details
  const stores = await query<{
    id: number;
    code: string;
    name: string;
    platform: string;
    order_count: string;
    credential_id: string | null;
    credential_code: string | null;
    credential_name: string | null;
    metadata: string | null;
    encrypted_data: string | null;
  }>(
    `SELECT 
      s.id,
      s.code,
      s.name,
      s.platform,
      COUNT(o.id) as order_count,
      c.id as credential_id,
      c.code as credential_code,
      c.name as credential_name,
      c.metadata,
      c.encrypted_data
    FROM stores s
    LEFT JOIN credentials c ON c.provider_type = s.platform 
      AND c.code = s.code
    LEFT JOIN orders o ON o.store_id = s.id
    WHERE s.id IN (1, 5, 6)
    GROUP BY s.id, s.code, s.name, s.platform, c.id, c.code, c.name, c.metadata, c.encrypted_data
    ORDER BY s.id`
  );

  console.log('Store Details:\n');
  for (const store of stores) {
    console.log(`Store ${store.id}: ${store.code} (${store.name})`);
    console.log(`  Platform: ${store.platform}`);
    console.log(`  Orders: ${store.order_count}`);
    console.log(`  Credential ID: ${store.credential_id || 'None'}`);
    console.log(`  Credential Code: ${store.credential_code || 'None'}`);
    console.log(`  Credential Name: ${store.credential_name || 'None'}`);
    
    if (store.metadata) {
      // metadata is already a JSONB object, not a string
      const metadata = typeof store.metadata === 'string' ? JSON.parse(store.metadata) : store.metadata;
      console.log(`  Metadata:`, JSON.stringify(metadata, null, 2));
      if (metadata && typeof metadata === 'object' && metadata.baseUrl) {
        console.log(`  Base URL: ${metadata.baseUrl}`);
      }
    }
    
    if (store.encrypted_data) {
      try {
        const decrypted = await decryptCredentials(store.encrypted_data);
        console.log(`  Decrypted Base URL: ${decrypted.baseUrl || 'N/A'}`);
        console.log(`  Decrypted Consumer Key: ${decrypted.consumerKey ? decrypted.consumerKey.substring(0, 10) + '...' : 'N/A'}`);
      } catch (error) {
        console.log(`  Could not decrypt credentials: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    }
    console.log('');
  }

  // Check if they have the same baseUrl
  const baseUrls = new Map<number, string>();
  for (const store of stores) {
    let baseUrl: string | null = null;
    
    if (store.metadata) {
      const metadata = typeof store.metadata === 'string' ? JSON.parse(store.metadata) : store.metadata;
      if (metadata && typeof metadata === 'object') {
        baseUrl = metadata.baseUrl || null;
      }
    }
    
    if (!baseUrl && store.encrypted_data) {
      try {
        const decrypted = await decryptCredentials(store.encrypted_data);
        baseUrl = decrypted.baseUrl || null;
      } catch (error) {
        // Skip
      }
    }
    
    if (baseUrl) {
      baseUrls.set(store.id, baseUrl.toLowerCase().trim());
    }
  }

  console.log('\n=== Base URL Comparison ===\n');
  const urlGroups = new Map<string, number[]>();
  for (const [storeId, url] of baseUrls.entries()) {
    if (!urlGroups.has(url)) {
      urlGroups.set(url, []);
    }
    urlGroups.get(url)!.push(storeId);
  }

  for (const [url, storeIds] of urlGroups.entries()) {
    console.log(`Base URL: ${url}`);
    console.log(`  Stores: ${storeIds.join(', ')}`);
    if (storeIds.length > 1) {
      console.log(`  ⚠️  DUPLICATE - These stores use the same credentials!`);
    }
    console.log('');
  }

  process.exit(0);
}

main();

