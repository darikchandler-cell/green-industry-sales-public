/**
 * Debug Amazon SP-API - Compare token usage
 */

import { neon } from '@neondatabase/serverless';
import { decryptCredentials } from './src/utils/encryption.js';
import { loadCredentialsFromDB } from './src/utils/loadCredentialsFromDB.js';
import { initDatabase } from './src/db.js';
import fetch from 'node-fetch';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env' });

const databaseUrl = process.env.NEON_DATABASE_URL;
const encryptionKey = process.env.CREDENTIALS_ENCRYPTION_KEY;

if (!databaseUrl || !encryptionKey) {
  console.error('Missing env vars');
  process.exit(1);
}

async function debug() {
  initDatabase(databaseUrl);
  
  // Load credentials
  const dbCredentials = await loadCredentialsFromDB();
  const store = dbCredentials.amazonStores[0];
  
  console.log('Store:', store.name);
  console.log('Env Prefix:', store.credentialsEnvPrefix);
  
  // Get credentials from env (what the code uses)
  const envPrefix = store.credentialsEnvPrefix;
  const clientId = process.env[`${envPrefix}_CLIENT_ID`];
  const clientSecret = process.env[`${envPrefix}_CLIENT_SECRET`];
  const refreshToken = process.env[`${envPrefix}_REFRESH_TOKEN`];
  
  console.log('\nCredentials from env:');
  console.log('  Client ID:', clientId?.substring(0, 30) + '...');
  console.log('  Client Secret:', clientSecret ? 'Set' : 'Missing');
  console.log('  Refresh Token:', refreshToken?.substring(0, 30) + '...');
  
  // Get token
  console.log('\nGetting LWA token...');
  const tokenResponse = await fetch('https://api.amazon.com/auth/o2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken!,
      client_id: clientId!,
      client_secret: clientSecret!,
    }),
  });
  
  const tokenData = await tokenResponse.json();
  const accessToken = tokenData.access_token;
  
  console.log('Access Token:', accessToken.substring(0, 50) + '...');
  
  // Test with different header combinations
  const url = `https://sellingpartnerapi-na.amazon.com/orders/v0/orders?MarketplaceIds=ATVPDKIKX0DER&CreatedAfter=${new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()}&MaxResultsPerPage=1`;
  
  console.log('\nTesting different header combinations...\n');
  
  // Test 1: Only x-amz-access-token
  console.log('Test 1: Only x-amz-access-token');
  const r1 = await fetch(url, {
    headers: { 'x-amz-access-token': accessToken },
  });
  console.log(`  Status: ${r1.status}`);
  if (!r1.ok) {
    const text = await r1.text();
    console.log(`  Error: ${text.substring(0, 200)}`);
  } else {
    console.log('  ✅ SUCCESS!');
  }
  
  // Test 2: x-amz-access-token + Content-Type
  console.log('\nTest 2: x-amz-access-token + Content-Type');
  const r2 = await fetch(url, {
    headers: {
      'x-amz-access-token': accessToken,
      'Content-Type': 'application/json',
    },
  });
  console.log(`  Status: ${r2.status}`);
  if (!r2.ok) {
    const text = await r2.text();
    console.log(`  Error: ${text.substring(0, 200)}`);
  } else {
    console.log('  ✅ SUCCESS!');
  }
  
  // Test 3: Authorization Bearer + x-amz-access-token
  console.log('\nTest 3: Authorization Bearer + x-amz-access-token');
  const r3 = await fetch(url, {
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'x-amz-access-token': accessToken,
      'Content-Type': 'application/json',
    },
  });
  console.log(`  Status: ${r3.status}`);
  if (!r3.ok) {
    const text = await r3.text();
    console.log(`  Error: ${text.substring(0, 200)}`);
  } else {
    console.log('  ✅ SUCCESS!');
    const data = await r3.json();
    console.log(`  Orders: ${data.payload?.Orders?.length || 0}`);
  }
  
  // Test 4: Only Authorization Bearer
  console.log('\nTest 4: Only Authorization Bearer');
  const r4 = await fetch(url, {
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
  });
  console.log(`  Status: ${r4.status}`);
  if (!r4.ok) {
    const text = await r4.text();
    console.log(`  Error: ${text.substring(0, 200)}`);
  } else {
    console.log('  ✅ SUCCESS!');
  }
}

debug().catch(console.error);


