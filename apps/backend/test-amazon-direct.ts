/**
 * Direct Amazon SP-API Test
 * 
 * This script directly queries the database, decrypts credentials,
 * and tests Amazon SP-API endpoints to determine the correct approach.
 */

import { neon } from '@neondatabase/serverless';
import { decryptCredentials } from './src/utils/encryption.js';
import fetch from 'node-fetch';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env' });

const databaseUrl = process.env.NEON_DATABASE_URL;
const encryptionKey = process.env.CREDENTIALS_ENCRYPTION_KEY;

if (!databaseUrl) {
  console.error('❌ NEON_DATABASE_URL environment variable is required');
  process.exit(1);
}

if (!encryptionKey) {
  console.error('❌ CREDENTIALS_ENCRYPTION_KEY environment variable is required');
  process.exit(1);
}

const sql = neon(databaseUrl);

interface LWATokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

async function getLWAToken(
  clientId: string,
  clientSecret: string,
  refreshToken: string
): Promise<string> {
  console.log('\n🔐 Getting LWA access token...');
  const response = await fetch('https://api.amazon.com/auth/o2/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
    }),
  });
  
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`LWA token error (${response.status}): ${errorText}`);
  }
  
  const data = await response.json() as LWATokenResponse;
  console.log('✅ LWA token obtained successfully');
  return data.access_token;
}

async function testEndpoint(
  name: string,
  url: string,
  accessToken: string
): Promise<{ success: boolean; status: number; error?: string; body?: any }> {
  console.log(`\n🧪 Testing: ${name}`);
  console.log(`   URL: ${url}`);
  
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'x-amz-access-token': accessToken,
        'Content-Type': 'application/json',
      },
    });
    
    const status = response.status;
    let body: any = null;
    
    try {
      const text = await response.text();
      if (text) {
        body = JSON.parse(text);
      }
    } catch {
      body = { raw: 'Could not parse response' };
    }
    
    if (response.ok) {
      console.log(`   ✅ Success (${status})`);
      if (body.payload?.Orders) {
        console.log(`   📦 Found ${body.payload.Orders.length} orders`);
      }
      return { success: true, status, body };
    } else {
      console.log(`   ❌ Failed (${status})`);
      const errorMsg = body.errors?.[0]?.message || body.message || body.error || 'Unknown error';
      console.log(`   Error: ${errorMsg}`);
      return { success: false, status, error: errorMsg, body };
    }
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    console.log(`   ❌ Error: ${errorMsg}`);
    return { success: false, status: 0, error: errorMsg };
  }
}

async function main() {
  console.log('🚀 Amazon SP-API Direct Test\n');
  console.log('='.repeat(60));
  
  try {
    // Query database for Amazon credentials
    console.log('\n📦 Querying database for Amazon credentials...');
    const credentials = await sql(`
      SELECT 
        id, provider_type, name, code, encrypted_data, metadata, is_active
      FROM credentials
      WHERE provider_type = 'amazon' AND is_active = true
      ORDER BY name
    `);
    
    if (credentials.length === 0) {
      console.log('❌ No active Amazon credentials found in database');
      return;
    }
    
    console.log(`✅ Found ${credentials.length} Amazon credential(s)\n`);
    
    const cred = credentials[0] as any;
    console.log(`Using credential: ${cred.name} (${cred.code})`);
    console.log(`Metadata:`, JSON.stringify(cred.metadata, null, 2));
    
    // Decrypt credentials
    console.log('\n🔓 Decrypting credentials...');
    const decrypted = await decryptCredentials(cred.encrypted_data);
    
    const clientId = decrypted.clientId as string;
    const clientSecret = decrypted.clientSecret as string;
    const refreshToken = decrypted.refreshToken as string;
    
    if (!clientId || !clientSecret || !refreshToken) {
      console.log('❌ Missing required credentials');
      console.log(`   Client ID: ${clientId ? '✅' : '❌'}`);
      console.log(`   Client Secret: ${clientSecret ? '✅' : '❌'}`);
      console.log(`   Refresh Token: ${refreshToken ? '✅' : '❌'}`);
      return;
    }
    
    console.log('✅ Credentials decrypted successfully');
    
    // Get region and marketplace IDs from metadata
    const region = (cred.metadata?.region as string) || 'na';
    const marketplaceIds = (cred.metadata?.marketplaceIds as string[]) || ['ATVPDKIKX0DER'];
    
    console.log(`\n📋 Configuration:`);
    console.log(`   Region: ${region}`);
    console.log(`   Marketplace IDs: ${marketplaceIds.join(', ')}`);
    
    // Get LWA token
    const accessToken = await getLWAToken(clientId, clientSecret, refreshToken);
    
    // Prepare test parameters
    const createdAfter = new Date();
    createdAfter.setDate(createdAfter.getDate() - 7); // Last 7 days
    const createdAfterISO = createdAfter.toISOString();
    const marketplaceIdsParam = marketplaceIds.join(',');
    
    console.log('\n' + '='.repeat(60));
    console.log('📡 Testing Different Endpoint Formats');
    console.log('='.repeat(60));
    
    const tests: Array<{ name: string; url: string }> = [];
    
    // Test 1: Geographic code format (na, eu, fe)
    if (region === 'na' || region.includes('us') || region.includes('ca') || !region.includes('-')) {
      tests.push({
        name: 'Geographic Code: na (North America)',
        url: `https://sellingpartnerapi-na.amazon.com/orders/v0/orders?MarketplaceIds=${marketplaceIdsParam}&CreatedAfter=${createdAfterISO}&MaxResultsPerPage=1`,
      });
    }
    
    if (region === 'eu' || region.includes('eu')) {
      tests.push({
        name: 'Geographic Code: eu (Europe)',
        url: `https://sellingpartnerapi-eu.amazon.com/orders/v0/orders?MarketplaceIds=${marketplaceIdsParam}&CreatedAfter=${createdAfterISO}&MaxResultsPerPage=1`,
      });
    }
    
    if (region === 'fe' || region.includes('ap-')) {
      tests.push({
        name: 'Geographic Code: fe (Far East)',
        url: `https://sellingpartnerapi-fe.amazon.com/orders/v0/orders?MarketplaceIds=${marketplaceIdsParam}&CreatedAfter=${createdAfterISO}&MaxResultsPerPage=1`,
      });
    }
    
    // Test 2: AWS region format (if region looks like AWS region)
    if (region.includes('-') && !['na', 'eu', 'fe'].includes(region.toLowerCase())) {
      tests.push({
        name: `AWS Region Format: ${region}`,
        url: `https://sellingpartnerapi-${region}.amazon.com/orders/v0/orders?MarketplaceIds=${marketplaceIdsParam}&CreatedAfter=${createdAfterISO}&MaxResultsPerPage=1`,
      });
    }
    
    // Test 3: Alternative format (no region)
    tests.push({
      name: 'Alternative: sellingpartnerapi.amazon.com (no region)',
      url: `https://sellingpartnerapi.amazon.com/orders/v0/orders?MarketplaceIds=${marketplaceIdsParam}&CreatedAfter=${createdAfterISO}&MaxResultsPerPage=1`,
    });
    
    // Run all tests
    const results: Array<{ name: string; result: any }> = [];
    
    for (const test of tests) {
      const result = await testEndpoint(test.name, test.url, accessToken);
      results.push({ name: test.name, result });
      
      // Small delay between tests
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
    // Summary
    console.log('\n' + '='.repeat(60));
    console.log('📊 Test Results Summary');
    console.log('='.repeat(60));
    
    const successful = results.filter(r => r.result.success);
    const failed = results.filter(r => !r.result.success);
    
    if (successful.length > 0) {
      console.log('\n✅ Successful Endpoints:');
      for (const { name, result } of successful) {
        console.log(`   ${name}`);
        console.log(`   Status: ${result.status}`);
        if (result.body?.payload?.Orders) {
          console.log(`   Orders: ${result.body.payload.Orders.length}`);
        }
      }
    }
    
    if (failed.length > 0) {
      console.log('\n❌ Failed Endpoints:');
      for (const { name, result } of failed) {
        console.log(`   ${name}`);
        console.log(`   Status: ${result.status}`);
        console.log(`   Error: ${result.error || 'Unknown'}`);
      }
    }
    
    // Recommendations
    console.log('\n' + '='.repeat(60));
    console.log('💡 Recommendations');
    console.log('='.repeat(60));
    
    if (successful.length > 0) {
      const best = successful[0];
      console.log(`\n✅ RECOMMENDED: Use this endpoint format`);
      console.log(`   ${best.name}`);
      console.log(`   Status: ${best.result.status}`);
      console.log(`\n   Update code to use this endpoint format.`);
    } else {
      console.log('\n⚠️  No successful endpoints found.');
      console.log('\n   Possible issues:');
      console.log('   1. AWS Signature V4 signing may be required');
      console.log('   2. IAM role ARN may need to be configured');
      console.log('   3. Marketplace IDs may be incorrect');
      console.log('   4. Credentials may not have proper permissions');
      console.log('   5. Region configuration may be wrong');
      
      // Show common error patterns
      const authErrors = failed.filter(r => r.result.status === 401 || r.result.status === 403);
      const dnsErrors = failed.filter(r => r.result.error?.includes('ENOTFOUND') || r.result.error?.includes('DNS'));
      
      if (authErrors.length > 0) {
        console.log('\n   🔐 Authentication errors detected - AWS signing likely required');
      }
      if (dnsErrors.length > 0) {
        console.log('\n   🌐 DNS errors detected - endpoint format is incorrect');
      }
    }
    
    // Show credential info
    console.log('\n' + '='.repeat(60));
    console.log('🔑 Credential Information');
    console.log('='.repeat(60));
    console.log(`   Store: ${cred.name} (${cred.code})`);
    console.log(`   Region Config: ${region}`);
    console.log(`   Marketplace IDs: ${marketplaceIds.join(', ')}`);
    console.log(`   Client ID: ${clientId.substring(0, 10)}...`);
    console.log(`   Has Refresh Token: ✅`);
    
  } catch (error) {
    console.error('\n❌ Test failed:', error instanceof Error ? error.message : String(error));
    if (error instanceof Error && error.stack) {
      console.error('\nStack trace:');
      console.error(error.stack);
    }
    process.exit(1);
  }
}

main()
  .then(() => {
    console.log('\n✅ Testing completed');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n❌ Testing failed:', error);
    process.exit(1);
  });


