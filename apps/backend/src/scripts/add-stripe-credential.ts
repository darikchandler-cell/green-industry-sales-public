/**
 * Add Stripe Credential Script
 * 
 * Adds a Stripe credential to the database for testing.
 * Usage: tsx src/scripts/add-stripe-credential.ts
 */

// Load .env file for local development
if (process.env.NODE_ENV !== 'production') {
  try {
    const { config } = await import('dotenv');
    config({ path: '.env' });
  } catch {
    // dotenv not available, skip
  }
}

import { initDatabase, query, queryOne } from '../db.js';
import { encryptCredentials } from '../utils/encryption.js';
import { loadConfig } from '../config.js';

const STRIPE_API_KEY = 'REDACTED_STRIPE_KEY';

async function addStripeCredential() {
  console.log('Adding Stripe credential...');

  const config = loadConfig();
  initDatabase(config.databaseUrl);

  const providerType = 'stripe';
  const name = 'Stripe Store (Test)';
  const code = 'stripe-store-1';
  const credentials = {
    apiKey: STRIPE_API_KEY,
  };
  const metadata = {};
  const isActive = true;

  try {
    // Check if credential already exists
    const existing = await queryOne<{ id: number; code: string }>(
      `SELECT id, code FROM credentials WHERE provider_type = $1 AND code = $2`,
      [providerType, code]
    );

    if (existing) {
      console.log(`⚠️  Credential already exists with code "${code}" (ID: ${existing.id})`);
      console.log('   To update it, delete the existing credential first or use a different code.');
      return;
    }

    // Encrypt credentials
    const encryptedData = await encryptCredentials(credentials);

    // Insert credential
    const result = await queryOne<{ id: number; uuid: string }>(
      `INSERT INTO credentials (
        provider_type, name, code, encrypted_data, metadata, is_active, created_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id, uuid`,
      [
        providerType,
        name,
        code,
        encryptedData,
        JSON.stringify(metadata),
        isActive,
        'script',
      ]
    );

    if (!result) {
      throw new Error('Failed to create credential');
    }

    console.log(`✅ Successfully added Stripe credential:`);
    console.log(`   ID: ${result.id}`);
    console.log(`   UUID: ${result.uuid}`);
    console.log(`   Name: ${name}`);
    console.log(`   Code: ${code}`);
    console.log(`   Provider: ${providerType}`);
    console.log(`   Active: ${isActive}`);
  } catch (error) {
    console.error('❌ Failed to add Stripe credential:', error);
    throw error;
  }
}

addStripeCredential()
  .then(() => {
    console.log('\n✅ Script completed successfully!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n❌ Script failed:', error);
    process.exit(1);
  });

