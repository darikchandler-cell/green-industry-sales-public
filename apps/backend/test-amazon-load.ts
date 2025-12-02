import { initDatabase } from './src/db.js';
import { loadCredentialsFromDB } from './src/utils/loadCredentialsFromDB.js';
import { loadConfig } from './src/config.js';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env' });

async function test() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);
  
  try {
    const dbCredentials = await loadCredentialsFromDB();
    console.log('\n=== Amazon Stores ===\n');
    console.log(`Total: ${dbCredentials.amazonStores.length}\n`);
    
    if (dbCredentials.amazonStores.length === 0) {
      console.log('❌ No Amazon stores loaded!');
      console.log('\nPossible reasons:');
      console.log('  1. Credentials failed to decrypt (encryption key mismatch)');
      console.log('  2. Missing required fields (clientId, clientSecret, refreshToken)');
      console.log('  3. Credential is inactive');
    } else {
      for (const store of dbCredentials.amazonStores) {
        console.log(`✅ ${store.name} (${store.code})`);
        console.log(`   Region: ${store.region}`);
        console.log(`   Marketplace IDs: ${store.marketplaceIds.join(', ')}`);
        console.log(`   Env Prefix: ${store.credentialsEnvPrefix}`);
        console.log('');
      }
    }
  } catch (error) {
    console.error('Error:', error instanceof Error ? error.message : error);
  }
}

test();
