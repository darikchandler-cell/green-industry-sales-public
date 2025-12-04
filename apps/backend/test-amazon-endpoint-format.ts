/**
 * Test Amazon SP-API Endpoint Format
 * 
 * Based on database query, we know:
 * - Region: us-west-2
 * - Seller ID: A3IZT1XRHEMH9Z
 * 
 * This script tests different endpoint formats to determine the correct one.
 * You'll need to provide credentials manually or fix decryption first.
 */

import fetch from 'node-fetch';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env' });

// From database query:
// Region: us-west-2
// Seller ID: A3IZT1XRHEMH9Z
// Default marketplace ID for US: ATVPDKIKX0DER

const REGION = 'us-west-2';
const MARKETPLACE_ID = 'ATVPDKIKX0DER'; // US marketplace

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
): Promise<{ success: boolean; status: number; error?: string; body?: any; dnsError?: boolean }> {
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
    const isDnsError = errorMsg.includes('ENOTFOUND') || errorMsg.includes('DNS') || errorMsg.includes('getaddrinfo');
    console.log(`   ❌ Error: ${errorMsg}`);
    if (isDnsError) {
      console.log(`   🌐 DNS resolution failed - endpoint doesn't exist`);
    }
    return { success: false, status: 0, error: errorMsg, dnsError: isDnsError };
  }
}

async function main() {
  console.log('🚀 Amazon SP-API Endpoint Format Test\n');
  console.log('='.repeat(60));
  console.log('Based on database query:');
  console.log(`  Region: ${REGION}`);
  console.log(`  Marketplace ID: ${MARKETPLACE_ID}`);
  console.log('='.repeat(60));
  
  // Get credentials from environment or prompt
  const clientId = process.env.AMAZON_CLIENT_ID || process.env.AMAZON_AWS_SELLER_CLIENT_ID;
  const clientSecret = process.env.AMAZON_CLIENT_SECRET || process.env.AMAZON_AWS_SELLER_CLIENT_SECRET;
  const refreshToken = process.env.AMAZON_REFRESH_TOKEN || process.env.AMAZON_AWS_SELLER_REFRESH_TOKEN;
  
  if (!clientId || !clientSecret || !refreshToken) {
    console.log('\n⚠️  Credentials not found in environment variables.');
    console.log('   Looking for:');
    console.log('     - AMAZON_CLIENT_ID or AMAZON_AWS_SELLER_CLIENT_ID');
    console.log('     - AMAZON_CLIENT_SECRET or AMAZON_AWS_SELLER_CLIENT_SECRET');
    console.log('     - AMAZON_REFRESH_TOKEN or AMAZON_AWS_SELLER_REFRESH_TOKEN');
    console.log('\n   Or set them manually in this script.');
    console.log('\n   Testing endpoint formats without authentication...\n');
    
    // Test DNS resolution only
    await testEndpointFormatsOnly();
    return;
  }
  
  console.log('\n✅ Credentials found in environment');
  
  // Get LWA token
  const accessToken = await getLWAToken(clientId, clientSecret, refreshToken);
  
  // Prepare test parameters
  const createdAfter = new Date();
  createdAfter.setDate(createdAfter.getDate() - 7); // Last 7 days
  const createdAfterISO = createdAfter.toISOString();
  
  console.log('\n' + '='.repeat(60));
  console.log('📡 Testing Different Endpoint Formats');
  console.log('='.repeat(60));
  
  const tests: Array<{ name: string; url: string }> = [
    // Geographic codes (most likely)
    {
      name: 'Geographic Code: na (North America)',
      url: `https://sellingpartnerapi-na.amazon.com/orders/v0/orders?MarketplaceIds=${MARKETPLACE_ID}&CreatedAfter=${createdAfterISO}&MaxResultsPerPage=1`,
    },
    {
      name: 'Geographic Code: eu (Europe)',
      url: `https://sellingpartnerapi-eu.amazon.com/orders/v0/orders?MarketplaceIds=${MARKETPLACE_ID}&CreatedAfter=${createdAfterISO}&MaxResultsPerPage=1`,
    },
    {
      name: 'Geographic Code: fe (Far East)',
      url: `https://sellingpartnerapi-fe.amazon.com/orders/v0/orders?MarketplaceIds=${MARKETPLACE_ID}&CreatedAfter=${createdAfterISO}&MaxResultsPerPage=1`,
    },
    // AWS region format (what's in database)
    {
      name: `AWS Region Format: ${REGION}`,
      url: `https://sellingpartnerapi-${REGION}.amazon.com/orders/v0/orders?MarketplaceIds=${MARKETPLACE_ID}&CreatedAfter=${createdAfterISO}&MaxResultsPerPage=1`,
    },
    // Alternative formats
    {
      name: 'No region suffix',
      url: `https://sellingpartnerapi.amazon.com/orders/v0/orders?MarketplaceIds=${MARKETPLACE_ID}&CreatedAfter=${createdAfterISO}&MaxResultsPerPage=1`,
    },
  ];
  
  // Run all tests
  const results: Array<{ name: string; result: any }> = [];
  
  for (const test of tests) {
    const result = await testEndpoint(test.name, test.url, accessToken);
    results.push({ name: test.name, result });
    
    // Small delay between tests
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  
  // Summary
  printSummary(results);
}

async function testEndpointFormatsOnly() {
  console.log('Testing endpoint DNS resolution (no auth)...\n');
  
  const endpoints = [
    'https://sellingpartnerapi-na.amazon.com',
    'https://sellingpartnerapi-eu.amazon.com',
    'https://sellingpartnerapi-fe.amazon.com',
    `https://sellingpartnerapi-${REGION}.amazon.com`,
    'https://sellingpartnerapi.amazon.com',
  ];
  
  for (const endpoint of endpoints) {
    try {
      const response = await fetch(`${endpoint}/orders/v0/orders`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      });
      console.log(`✅ ${endpoint} - DNS resolves (status: ${response.status})`);
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      if (errorMsg.includes('ENOTFOUND') || errorMsg.includes('DNS')) {
        console.log(`❌ ${endpoint} - DNS resolution failed`);
      } else {
        console.log(`⚠️  ${endpoint} - ${errorMsg.substring(0, 50)}`);
      }
    }
  }
}

function printSummary(results: Array<{ name: string; result: any }>) {
  console.log('\n' + '='.repeat(60));
  console.log('📊 Test Results Summary');
  console.log('='.repeat(60));
  
  const successful = results.filter(r => r.result.success);
  const failed = results.filter(r => !r.result.success);
  const dnsErrors = results.filter(r => r.result.dnsError);
  
  if (successful.length > 0) {
    console.log('\n✅ Successful Endpoints:');
    for (const { name, result } of successful) {
      console.log(`   ${name}`);
      console.log(`   Status: ${result.status}`);
      if (result.body?.payload?.Orders) {
        console.log(`   Orders: ${result.body.payload.Orders.length}`);
      }
    }
    console.log(`\n💡 RECOMMENDATION: Use the first successful endpoint format above.`);
  }
  
  if (dnsErrors.length > 0) {
    console.log('\n🌐 DNS Resolution Failed (endpoint doesn\'t exist):');
    for (const { name } of dnsErrors) {
      console.log(`   ❌ ${name}`);
    }
  }
  
  if (failed.length > 0 && dnsErrors.length < failed.length) {
    console.log('\n❌ Failed Endpoints (endpoint exists but request failed):');
    for (const { name, result } of failed.filter(r => !r.result.dnsError)) {
      console.log(`   ${name}`);
      console.log(`   Status: ${result.status}`);
      console.log(`   Error: ${result.error || 'Unknown'}`);
      
      if (result.status === 401 || result.status === 403) {
        console.log(`   ⚠️  Authentication error - may need AWS Signature V4 signing`);
      }
    }
  }
  
  if (successful.length === 0) {
    console.log('\n⚠️  No successful endpoints found.');
    console.log('\n   Next steps:');
    console.log('   1. Check if AWS Signature V4 signing is required');
    console.log('   2. Verify credentials have proper permissions');
    console.log('   3. Check marketplace ID is correct');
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


