import { initDatabase } from './src/db.js';
import { loadCredentialsFromDB } from './src/utils/loadCredentialsFromDB.js';
import { loadConfig } from './src/config.js';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env' });

async function test() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);
  
  try {
    console.log('\n=== Testing Amazon Credential Load ===\n');
    const dbCredentials = await loadCredentialsFromDB();
    
    if (dbCredentials.amazonStores.length === 0) {
      console.log('❌ No Amazon stores loaded');
      console.log('\nThis means the credential exists but:');
      console.log('  1. Failed to decrypt (encryption key mismatch), OR');
      console.log('  2. Missing required fields (clientId, clientSecret, refreshToken)');
      console.log('\nSolution: Edit the credential in the UI and re-enter ALL fields:');
      console.log('  - Client ID');
      console.log('  - Client Secret');
      console.log('  - Refresh Token');
      console.log('  - Region (e.g., us-east-1)');
      console.log('  - Marketplace IDs (e.g., ATVPDKIKX0DER)');
    } else {
      console.log(`✅ Loaded ${dbCredentials.amazonStores.length} Amazon store(s):\n`);
      for (const store of dbCredentials.amazonStores) {
        console.log(`  ${store.name} (${store.code})`);
        console.log(`    Region: ${store.region}`);
        console.log(`    Marketplace IDs: ${store.marketplaceIds.join(', ')}`);
        console.log(`    Env Prefix: ${store.credentialsEnvPrefix}`);
        console.log('');
      }
    }
  } catch (error) {
    console.error('Error:', error instanceof Error ? error.message : error);
  }
}

test();
