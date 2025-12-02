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
    updated_at: Date;
  }>(
    `SELECT id, code, name, is_active, metadata, updated_at
     FROM credentials
     WHERE provider_type = 'amazon'
     ORDER BY updated_at DESC`
  );
  
  console.log('\n=== Amazon Credentials (Latest First) ===\n');
  for (const cred of creds) {
    console.log(`${cred.name} (${cred.code})`);
    console.log(`  Active: ${cred.is_active}`);
    console.log(`  Last Updated: ${new Date(cred.updated_at).toLocaleString()}`);
    console.log(`  Metadata:`, JSON.stringify(cred.metadata, null, 2));
    console.log('');
  }
}

check();
