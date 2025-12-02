import { initDatabase, query } from './src/db.js';
import { loadConfig } from './src/config.js';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env' });

async function check() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);
  
  const creds = await query<{
    id: number;
    code: string;
    name: string;
    is_active: boolean;
    metadata: any;
  }>(
    `SELECT id, code, name, is_active, metadata
     FROM credentials
     WHERE provider_type = 'amazon'`
  );
  
  console.log('\n=== Amazon Credentials in Database ===\n');
  for (const cred of creds) {
    console.log(`${cred.name} (${cred.code})`);
    console.log(`  Active: ${cred.is_active}`);
    console.log(`  Region: ${cred.metadata?.region || 'NOT SET (will default to us-east-1)'}`);
    console.log(`  Marketplace IDs: ${cred.metadata?.marketplaceIds ? cred.metadata.marketplaceIds.join(', ') : 'NOT SET (will default to ATVPDKIKX0DER)'}`);
    console.log('');
  }
}

check();
