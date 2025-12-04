/**
 * Verify Encryption Key Match
 * 
 * This script verifies that the encryption key in the environment
 * can decrypt existing credentials in the database.
 * 
 * Usage:
 *   CREDENTIALS_ENCRYPTION_KEY=your-key tsx scripts/verify-encryption-key-match.ts
 */

import { query } from '@/lib/db';
import { decryptCredentials } from '@/lib/encryption';

async function verifyEncryptionKey() {
  const encryptionKey = process.env.CREDENTIALS_ENCRYPTION_KEY;
  
  if (!encryptionKey) {
    console.error('❌ CREDENTIALS_ENCRYPTION_KEY environment variable is required');
    process.exit(1);
  }

  console.log('🔐 Verifying encryption key...\n');
  console.log(`Key (first 20 chars): ${encryptionKey.substring(0, 20)}...\n`);

  try {
    // Get all credentials
    const credentials = await query<{
      id: number;
      name: string;
      providerType: string;
      encryptedData: string;
    }>(
      `SELECT 
        id, name, provider_type as "providerType",
        encrypted_data as "encryptedData"
      FROM credentials
      WHERE is_active = true
      LIMIT 10`
    );

    if (credentials.length === 0) {
      console.log('⚠️  No active credentials found in database');
      return;
    }

    console.log(`📋 Testing decryption on ${credentials.length} credential(s)...\n`);

    let successCount = 0;
    let failureCount = 0;
    const failures: Array<{ id: number; name: string; error: string }> = [];

    for (const cred of credentials) {
      try {
        const decrypted = await decryptCredentials(cred.encryptedData);
        console.log(`✅ ${cred.name} (${cred.providerType}) - Decryption successful`);
        successCount++;
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        console.log(`❌ ${cred.name} (${cred.providerType}) - Decryption failed: ${errorMessage}`);
        failureCount++;
        failures.push({
          id: cred.id,
          name: cred.name,
          error: errorMessage,
        });
      }
    }

    console.log('\n📊 Summary:');
    console.log(`   ✅ Success: ${successCount}`);
    console.log(`   ❌ Failed: ${failureCount}`);

    if (failures.length > 0) {
      console.log('\n❌ Failed Credentials:');
      failures.forEach(f => {
        console.log(`   - ${f.name} (ID: ${f.id}): ${f.error}`);
      });
      
      console.log('\n⚠️  The encryption key does NOT match the key used to encrypt these credentials.');
      console.log('   You may need to:');
      console.log('   1. Use the correct encryption key');
      console.log('   2. Re-enter the credentials (they will be re-encrypted with the new key)');
      process.exit(1);
    } else {
      console.log('\n✅ All credentials can be decrypted successfully!');
      console.log('   The encryption key matches the key used to encrypt the credentials.');
    }
  } catch (error) {
    console.error('❌ Error verifying encryption key:', error);
    process.exit(1);
  }
}

verifyEncryptionKey().catch(console.error);

