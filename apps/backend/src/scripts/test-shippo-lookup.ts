/**
 * Test Shippo credential lookup for stores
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

import { initDatabase, query, getShippoCredentialForStore } from '../db.js';
import { loadConfig } from '../config.js';

async function main() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);

  console.log('Testing Shippo credential lookup for stores...\n');

  // Get all stores
  const stores = await query<{ id: number; name: string; code: string }>(
    `SELECT id, name, code FROM stores ORDER BY id`
  );

  console.log(`Testing ${stores.length} stores:\n`);

  for (const store of stores) {
    const credentialId = await getShippoCredentialForStore(store.id);
    if (credentialId) {
      console.log(`✅ Store ${store.id} (${store.name}): Found credential ID ${credentialId}`);
    } else {
      console.log(`❌ Store ${store.id} (${store.name}): No Shippo credential found`);
    }
  }

  // Also test the direct query
  console.log('\n\nDirect query test:');
  const directQuery = await query<{ store_id: number; credential_id: number }>(
    `SELECT store_id, credential_id FROM shippo_store_associations`
  );
  console.log('Direct query results:', JSON.stringify(directQuery, null, 2));
}

main().catch(console.error);

