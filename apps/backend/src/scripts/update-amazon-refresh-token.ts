/**
 * Update Amazon Refresh Token
 * 
 * After re-authorizing the application in Seller Central, you may need to update the refresh token.
 * Run this script and provide the new refresh token when prompted.
 */

import { neon } from '@neondatabase/serverless';
import { encryptCredentials, decryptCredentials } from '../utils/encryption.js';
import * as dotenv from 'dotenv';
import * as readline from 'readline';

dotenv.config({ path: '.env' });

const databaseUrl = process.env.NEON_DATABASE_URL;
const encryptionKey = process.env.CREDENTIALS_ENCRYPTION_KEY;

if (!databaseUrl || !encryptionKey) {
  console.error('Missing env vars');
  process.exit(1);
}

const sql = neon(databaseUrl);

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

function question(prompt: string): Promise<string> {
  return new Promise((resolve) => {
    rl.question(prompt, resolve);
  });
}

async function updateRefreshToken() {
  console.log('🔄 Update Amazon Refresh Token\n');
  console.log('='.repeat(60));
  
  try {
    // Get existing credential
    const credentials = await sql(`
      SELECT id, name, code, encrypted_data
      FROM credentials
      WHERE provider_type = 'amazon' AND code = 'aws-seller'
    `);
    
    if (credentials.length === 0) {
      console.error('❌ Amazon credential not found');
      process.exit(1);
    }
    
    const cred = credentials[0] as any;
    console.log(`Found: ${cred.name} (${cred.code})\n`);
    
    // Decrypt
    const decrypted = await decryptCredentials(cred.encrypted_data);
    console.log('Current refresh token:', decrypted.refreshToken?.substring(0, 50) + '...\n');
    
    // Get new token
    const newToken = await question('Enter new refresh token (or press Enter to keep current): ');
    
    if (!newToken.trim()) {
      console.log('Keeping current token');
      rl.close();
      return;
    }
    
    // Update
    const updated = {
      ...decrypted,
      refreshToken: newToken.trim(),
    };
    
    const encrypted = await encryptCredentials(updated);
    
    await sql(`
      UPDATE credentials
      SET encrypted_data = $1, updated_at = NOW()
      WHERE id = $2
    `, [encrypted, cred.id]);
    
    console.log('\n✅ Refresh token updated!');
    
  } catch (error) {
    console.error('Error:', error);
  } finally {
    rl.close();
  }
}

updateRefreshToken();


