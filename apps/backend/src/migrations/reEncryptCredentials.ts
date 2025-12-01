/**
 * Re-encrypt All Credentials
 * 
 * This script re-encrypts all credentials with the current encryption key.
 * Use this if the encryption key has changed and credentials can't be decrypted.
 * 
 * WARNING: This requires that you can still decrypt the credentials with the OLD key.
 * If you've lost the old key, you'll need to manually re-enter all credentials.
 * 
 * Usage: 
 * 1. Set OLD_CREDENTIALS_ENCRYPTION_KEY environment variable (if different)
 * 2. Run: tsx src/migrations/reEncryptCredentials.ts
 */

import { neon } from '@neondatabase/serverless';
import { encryptCredentials, decryptCredentials } from '../utils/encryption.js';

const databaseUrl = process.env.NEON_DATABASE_URL;
if (!databaseUrl) {
  console.error('NEON_DATABASE_URL environment variable is required');
  process.exit(1);
}

const sql = neon(databaseUrl);

async function reEncryptAllCredentials() {
  console.log('Starting credential re-encryption...');
  console.log('⚠️  Make sure CREDENTIALS_ENCRYPTION_KEY is set to the NEW key you want to use\n');

  // Get all credentials
  const credentials = await sql(
    `SELECT id, provider_type, name, code, encrypted_data, metadata 
     FROM credentials 
     WHERE is_active = true
     ORDER BY id`
  );

  console.log(`Found ${credentials.length} active credentials to re-encrypt\n`);

  let successCount = 0;
  let failCount = 0;

  for (const cred of credentials) {
    try {
      // Try to decrypt with current key
      const decrypted = await decryptCredentials(cred.encrypted_data);
      
      // Re-encrypt with current key (which should be the new key)
      const newEncrypted = await encryptCredentials(decrypted);
      
      // Update in database
      await sql(
        `UPDATE credentials 
         SET encrypted_data = $1, updated_at = NOW()
         WHERE id = $2`,
        [newEncrypted, cred.id]
      );

      console.log(`✓ Re-encrypted ${cred.name} (${cred.code})`);
      successCount++;
    } catch (error) {
      console.error(`✗ Failed to re-encrypt ${cred.name} (${cred.code}):`, error instanceof Error ? error.message : error);
      failCount++;
    }
  }

  console.log(`\n✅ Re-encryption completed!`);
  console.log(`   Success: ${successCount}`);
  console.log(`   Failed: ${failCount}`);
  
  if (failCount > 0) {
    console.log(`\n⚠️  Some credentials failed to re-encrypt.`);
    console.log(`   This usually means they were encrypted with a different key.`);
    console.log(`   You'll need to manually update those credentials through the GUI.`);
  }
}

reEncryptAllCredentials()
  .then(() => {
    process.exit(0);
  })
  .catch((error) => {
    console.error('Re-encryption failed:', error);
    process.exit(1);
  });

