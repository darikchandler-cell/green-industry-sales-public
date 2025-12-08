/**
 * Backfill Hetzner Costs Script
 * 
 * Creates Hetzner credential and runs initial sync to populate infrastructure_costs table
 * 
 * Run with: npx tsx apps/backend/src/scripts/backfill-hetzner-costs.ts
 */

import { initDatabase, query, queryOne } from '../db.js';
import { encryptCredentials } from '../utils/encryption.js';
import { syncHetznerCosts } from '../sync/syncHetznerCosts.js';
import { logger } from '../utils/logger.js';

const log = logger.child({ module: 'backfill-hetzner-costs' });

interface HetznerCredentialInput {
  name: string;
  code: string;
  apiToken: string;
  metadata?: Record<string, unknown>;
}

async function addHetznerCredential(input: HetznerCredentialInput): Promise<number> {
  // Check if credential already exists
  const existing = await queryOne<{ id: number }>(
    `SELECT id FROM credentials WHERE provider_type = 'hetzner' AND code = $1`,
    [input.code]
  );

  if (existing) {
    log.info(`Hetzner credential ${input.code} already exists, updating...`);
    
    const encryptedData = await encryptCredentials({ apiToken: input.apiToken });
    
    await query(
      `UPDATE credentials 
       SET encrypted_data = $1, metadata = $2, updated_at = NOW()
       WHERE id = $3`,
      [encryptedData, input.metadata ? JSON.stringify(input.metadata) : null, existing.id]
    );
    
    return existing.id;
  }

  // Create new credential
  const encryptedData = await encryptCredentials({ apiToken: input.apiToken });
  
  const result = await queryOne<{ id: number }>(
    `INSERT INTO credentials (provider_type, name, code, encrypted_data, metadata, is_active)
     VALUES ('hetzner', $1, $2, $3, $4, true)
     RETURNING id`,
    [input.name, input.code, encryptedData, input.metadata ? JSON.stringify(input.metadata) : null]
  );

  if (!result) {
    throw new Error('Failed to create Hetzner credential');
  }

  log.info(`Created Hetzner credential ${input.code} with ID ${result.id}`);
  return result.id;
}

async function main() {
  console.log('🚀 Starting Hetzner costs backfill...\n');

  try {
    const databaseUrl = process.env.NEON_DATABASE_URL;
    if (!databaseUrl) {
      console.error('❌ NEON_DATABASE_URL environment variable is required');
      process.exit(1);
    }
    initDatabase(databaseUrl);
    
    // Step 1: Check for existing Hetzner credentials (skip auto-creation)
    // Credentials should be created via the UI at /dashboard/credentials
    const existingCreds = await query<{ id: number; name: string }>(
      `SELECT id, name FROM credentials WHERE provider_type = 'hetzner' AND is_active = true`
    );
    
    if (existingCreds.length === 0) {
      console.log('📝 Step 1: No Hetzner credentials found');
      console.log('   ⚠️ Please create a Hetzner credential via the UI at /dashboard/credentials\n');
      console.log('   Or set HETZNER_API_TOKEN, HETZNER_CREDENTIAL_NAME, and HETZNER_CREDENTIAL_CODE env vars\n');
      
      // Only create if env vars are explicitly set
      const HETZNER_API_TOKEN = process.env.HETZNER_API_TOKEN;
      const CREDENTIAL_NAME = process.env.HETZNER_CREDENTIAL_NAME;
      const CREDENTIAL_CODE = process.env.HETZNER_CREDENTIAL_CODE;
      
      if (HETZNER_API_TOKEN && CREDENTIAL_NAME && CREDENTIAL_CODE) {
        console.log('   Creating credential from environment variables...');
        const credentialId = await addHetznerCredential({
          name: CREDENTIAL_NAME,
          code: CREDENTIAL_CODE,
          apiToken: HETZNER_API_TOKEN,
          metadata: {
            description: 'Hetzner Cloud account',
            addedAt: new Date().toISOString(),
          },
        });
        console.log(`   ✓ Credential ID: ${credentialId}\n`);
      } else {
        process.exit(0);
      }
    } else {
      console.log('📝 Step 1: Found existing Hetzner credentials');
      existingCreds.forEach(c => console.log(`   ✓ ${c.name} (ID: ${c.id})`));
      console.log('');
    }

    // Step 2: Run sync to fetch and save costs
    console.log('📊 Step 2: Syncing Hetzner costs...');
    const results = await syncHetznerCosts();

    if (results.length === 0) {
      console.log('   ⚠️ No credentials found or processed\n');
    } else {
      for (const result of results) {
        if (result.success) {
          console.log(`   ✓ ${result.credentialName}:`);
          console.log(`     - Servers: ${result.serversProcessed}`);
          console.log(`     - Floating IPs: ${result.floatingIPsProcessed}`);
          console.log(`     - Volumes: ${result.volumesProcessed}`);
          console.log(`     - Load Balancers: ${result.loadBalancersProcessed}`);
          console.log(`     - Monthly Total: €${result.totalMonthlyEUR.toFixed(2)} (~$${result.totalMonthlyUSD.toFixed(2)} USD)`);
        } else {
          console.log(`   ✗ ${result.credentialName}: ${result.error}`);
        }
      }
      console.log('');
    }

    // Step 3: Display summary of infrastructure costs in DB
    console.log('📈 Step 3: Infrastructure costs summary...');
    const costsSummary = await query<{
      provider: string;
      cost_type: string;
      count: string;
      total_eur: string;
      total_usd: string;
    }>(
      `SELECT 
        provider,
        cost_type,
        COUNT(*) as count,
        SUM(amount) as total_eur,
        SUM(amount_usd) as total_usd
       FROM infrastructure_costs
       GROUP BY provider, cost_type
       ORDER BY provider, total_usd DESC`
    );

    if (costsSummary.length === 0) {
      console.log('   No infrastructure costs found in database\n');
    } else {
      console.log('\n   | Provider | Type           | Count | Monthly EUR | Monthly USD |');
      console.log('   |----------|----------------|-------|-------------|-------------|');
      
      let grandTotalEUR = 0;
      let grandTotalUSD = 0;
      
      for (const row of costsSummary) {
        const eur = parseFloat(row.total_eur);
        const usd = parseFloat(row.total_usd);
        grandTotalEUR += eur;
        grandTotalUSD += usd;
        
        console.log(
          `   | ${row.provider.padEnd(8)} | ${row.cost_type.padEnd(14)} | ${row.count.padStart(5)} | €${eur.toFixed(2).padStart(10)} | $${usd.toFixed(2).padStart(10)} |`
        );
      }
      
      console.log('   |----------|----------------|-------|-------------|-------------|');
      console.log(
        `   | ${'TOTAL'.padEnd(8)} | ${''.padEnd(14)} | ${''.padStart(5)} | €${grandTotalEUR.toFixed(2).padStart(10)} | $${grandTotalUSD.toFixed(2).padStart(10)} |`
      );
      console.log('');
    }

    // Step 4: Show server associations (if any)
    console.log('🔗 Step 4: Server-to-store associations...');
    const associations = await query<{
      server_id: string;
      server_name: string;
      store_id: number | null;
      store_name: string | null;
    }>(
      `SELECT 
        hsa.server_id,
        hsa.server_name,
        hsa.store_id,
        s.name as store_name
       FROM hetzner_server_store_associations hsa
       LEFT JOIN stores s ON s.id = hsa.store_id
       ORDER BY hsa.server_name`
    );

    if (associations.length === 0) {
      console.log('   No server associations found\n');
    } else {
      console.log('\n   | Server ID | Server Name              | Store                    |');
      console.log('   |-----------|--------------------------|--------------------------|');
      
      for (const row of associations) {
        console.log(
          `   | ${row.server_id.padEnd(9)} | ${(row.server_name || 'N/A').substring(0, 24).padEnd(24)} | ${(row.store_name || 'Not assigned').substring(0, 24).padEnd(24)} |`
        );
      }
      console.log('');
    }

    // Step 5: List available stores for assignment
    console.log('🏪 Step 5: Available stores for assignment...');
    const stores = await query<{
      id: number;
      name: string;
      code: string;
      platform: string;
    }>(
      `SELECT id, name, code, platform FROM stores WHERE is_active = true ORDER BY name`
    );

    if (stores.length === 0) {
      console.log('   No active stores found\n');
    } else {
      console.log('\n   | ID  | Name                     | Code           | Platform   |');
      console.log('   |-----|--------------------------|----------------|------------|');
      
      for (const store of stores) {
        console.log(
          `   | ${store.id.toString().padStart(3)} | ${store.name.substring(0, 24).padEnd(24)} | ${store.code.substring(0, 14).padEnd(14)} | ${store.platform.padEnd(10)} |`
        );
      }
      console.log('');
    }

    console.log('✅ Hetzner costs backfill completed successfully!\n');
    console.log('Next steps:');
    console.log('  1. Assign servers to stores using the API: POST /api/hetzner/store-associations');
    console.log('  2. View infrastructure costs in the dashboard');
    console.log('  3. Set up periodic sync (e.g., daily cron job)');
    console.log('');

  } catch (error) {
    console.error('❌ Backfill failed:', error);
    process.exit(1);
  }
}

main();

