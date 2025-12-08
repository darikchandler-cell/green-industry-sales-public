import { neon } from '@neondatabase/serverless';
import * as dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(__dirname, '../apps/backend/.env') });

const databaseUrl = process.env.NEON_DATABASE_URL;
if (!databaseUrl) {
  console.error('NEON_DATABASE_URL not found');
  process.exit(1);
}

const sql = neon(databaseUrl);

async function fixConstraint() {
  // First, list all constraints on the table
  const constraints = await sql`
    SELECT constraint_name, constraint_type
    FROM information_schema.table_constraints
    WHERE table_name = 'hetzner_server_store_associations'
  `;
  console.log('Current constraints:', constraints);
  
  // Drop the old constraint
  try {
    await sql`ALTER TABLE hetzner_server_store_associations DROP CONSTRAINT IF EXISTS hetzner_server_store_associations_credential_id_server_id_key`;
    console.log('✅ Dropped old constraint (credential_id, server_id)');
  } catch (e: unknown) {
    const error = e as Error;
    console.log('⚠️ Could not drop old constraint:', error.message);
  }
  
  // Add new constraint if it doesn't exist
  try {
    await sql`ALTER TABLE hetzner_server_store_associations ADD CONSTRAINT hetzner_server_store_associations_unique_server_store UNIQUE (credential_id, server_id, store_id)`;
    console.log('✅ Added new constraint (credential_id, server_id, store_id)');
  } catch (e: unknown) {
    const error = e as Error;
    if (error.message.includes('already exists')) {
      console.log('✅ New constraint already exists');
    } else {
      console.log('⚠️ Could not add new constraint:', error.message);
    }
  }
  
  // Verify final state
  const finalConstraints = await sql`
    SELECT constraint_name, constraint_type
    FROM information_schema.table_constraints
    WHERE table_name = 'hetzner_server_store_associations'
  `;
  console.log('\nFinal constraints:', finalConstraints);
}

fixConstraint().catch(console.error);

