/**
 * Test Amazon SP-API Endpoints
 * 
 * This script tests different endpoint formats and authentication methods
 * to determine the correct approach before modifying the main code.
 * 
 * It loads credentials from the database and tests:
 * 1. Different endpoint URL formats
 * 2. Authentication headers
 * 3. Request formats
 */

// Load .env file for local development
import { config } from 'dotenv';
config({ path: '.env' });

import { initDatabase } from './src/db.js';
import { loadCredentialsFromDB } from './src/utils/loadCredentialsFromDB.js';
import { loadConfig } from './src/config.js';
import fetch from 'node-fetch';
import { logger } from './src/utils/logger.js';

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
  accessToken: string,
  headers: Record<string, string> = {}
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
        ...headers,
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
      return { success: true, status, body };
    } else {
      console.log(`   ❌ Failed (${status})`);
      console.log(`   Response:`, JSON.stringify(body, null, 2));
      return { success: false, status, error: body.message || body.error || 'Unknown error', body };
    }
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    console.log(`   ❌ Error: ${errorMsg}`);
    return { success: false, status: 0, error: errorMsg };
  }
}

async function testAmazonEndpoints() {
  console.log('🚀 Amazon SP-API Endpoint Testing\n');
  console.log('=' .repeat(60));
  
  try {
    // Load config
    const config = loadConfig();
    
    // Initialize database
    initDatabase(config.databaseUrl);
    
    // Load credentials from database
    console.log('\n📦 Loading credentials from database...');
    const dbCredentials = await loadCredentialsFromDB();
    
    if (dbCredentials.amazonStores.length === 0) {
      console.log('❌ No Amazon stores found in credentials');
      return;
    }
    
    const store = dbCredentials.amazonStores[0];
    console.log(`✅ Found Amazon store: ${store.name} (${store.code})`);
    console.log(`   Region: ${store.region}`);
    console.log(`   Marketplace IDs: ${store.marketplaceIds.join(', ')}`);
    
    // Get credentials from env
    const clientId = process.env[`${store.credentialsEnvPrefix}_CLIENT_ID`];
    const clientSecret = process.env[`${store.credentialsEnvPrefix}_CLIENT_SECRET`];
    const refreshToken = process.env[`${store.credentialsEnvPrefix}_REFRESH_TOKEN`];
    
    if (!clientId || !clientSecret || !refreshToken) {
      console.log('❌ Missing credentials in environment');
      console.log(`   Looking for: ${store.credentialsEnvPrefix}_CLIENT_ID`);
      console.log(`   Looking for: ${store.credentialsEnvPrefix}_CLIENT_SECRET`);
      console.log(`   Looking for: ${store.credentialsEnvPrefix}_REFRESH_TOKEN`);
      return;
    }
    
    console.log('✅ Credentials found in environment');
    
    // Get LWA token
    const accessToken = await getLWAToken(clientId, clientSecret, refreshToken);
    
    // Test different endpoint formats
    const marketplaceIds = store.marketplaceIds.join(',');
    const createdAfter = new Date();
    createdAfter.setDate(createdAfter.getDate() - 7); // Last 7 days
    const createdAfterISO = createdAfter.toISOString();
    
    console.log('\n' + '='.repeat(60));
    console.log('📡 Testing Different Endpoint Formats');
    console.log('='.repeat(60));
    
    const tests: Array<{ name: string; url: string; headers?: Record<string, string> }> = [];
    
    // Test 1: Geographic code format (na, eu, fe)
    if (store.region === 'na' || store.region?.includes('us') || store.region?.includes('ca')) {
      tests.push({
        name: 'Geographic Code: na (North America)',
        url: `https://sellingpartnerapi-na.amazon.com/orders/v0/orders?MarketplaceIds=${marketplaceIds}&CreatedAfter=${createdAfterISO}&MaxResultsPerPage=1`,
      });
    }
    
    if (store.region === 'eu' || store.region?.includes('eu')) {
      tests.push({
        name: 'Geographic Code: eu (Europe)',
        url: `https://sellingpartnerapi-eu.amazon.com/orders/v0/orders?MarketplaceIds=${marketplaceIds}&CreatedAfter=${createdAfterISO}&MaxResultsPerPage=1`,
      });
    }
    
    if (store.region === 'fe' || store.region?.includes('ap-')) {
      tests.push({
        name: 'Geographic Code: fe (Far East)',
        url: `https://sellingpartnerapi-fe.amazon.com/orders/v0/orders?MarketplaceIds=${marketplaceIds}&CreatedAfter=${createdAfterISO}&MaxResultsPerPage=1`,
      });
    }
    
    // Test 2: AWS region format (if region is AWS region)
    if (store.region && store.region.includes('-')) {
      tests.push({
        name: `AWS Region Format: ${store.region}`,
        url: `https://sellingpartnerapi-${store.region}.amazon.com/orders/v0/orders?MarketplaceIds=${marketplaceIds}&CreatedAfter=${createdAfterISO}&MaxResultsPerPage=1`,
      });
    }
    
    // Test 3: Alternative formats
    tests.push({
      name: 'Alternative: sellingpartnerapi.amazon.com (no region)',
      url: `https://sellingpartnerapi.amazon.com/orders/v0/orders?MarketplaceIds=${marketplaceIds}&CreatedAfter=${createdAfterISO}&MaxResultsPerPage=1`,
    });
    
    // Run all tests
    const results: Array<{ name: string; result: any }> = [];
    
    for (const test of tests) {
      const result = await testEndpoint(test.name, test.url, accessToken, test.headers);
      results.push({ name: test.name, result });
      
      // If successful, show the response structure
      if (result.success && result.body) {
        console.log(`\n   📄 Response structure:`);
        console.log(JSON.stringify(result.body, null, 2).substring(0, 500) + '...');
      }
      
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
      console.log(`\n✅ Use this endpoint format: ${best.name}`);
      console.log(`   This endpoint returned status ${best.result.status}`);
    } else {
      console.log('\n⚠️  No successful endpoints found.');
      console.log('   Common issues:');
      console.log('   1. Check if AWS Signature V4 signing is required');
      console.log('   2. Verify IAM role ARN is configured');
      console.log('   3. Check if marketplace IDs are correct');
      console.log('   4. Verify credentials have proper permissions');
    }
    
    // Check if AWS credentials might be needed
    console.log('\n📝 Note: Amazon SP-API may require:');
    console.log('   - AWS Access Key ID');
    console.log('   - AWS Secret Access Key');
    console.log('   - IAM Role ARN');
    console.log('   - AWS Signature V4 signing');
    console.log('\n   Current implementation uses only LWA token.');
    console.log('   If all tests fail, AWS signing may be required.');
    
  } catch (error) {
    console.error('\n❌ Test failed:', error instanceof Error ? error.message : String(error));
    if (error instanceof Error && error.stack) {
      console.error('\nStack trace:');
      console.error(error.stack);
    }
    process.exit(1);
  }
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('test-amazon-endpoints.ts')) {
  testAmazonEndpoints()
    .then(() => {
      console.log('\n✅ Testing completed');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n❌ Testing failed:', error);
      process.exit(1);
    });
}

