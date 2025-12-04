/**
 * Deep Diagnosis of Amazon SP-API Issues
 * 
 * Tests various aspects of Amazon SP-API to identify the exact issue:
 * 1. LWA token generation
 * 2. Marketplace participations check
 * 3. Orders API with different header combinations
 * 4. Different endpoint formats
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

import fetch from 'node-fetch';
import { initDatabase } from './db.js';
import { loadCredentialsFromDB } from './utils/loadCredentialsFromDB.js';
import { loadConfig } from './config.js';

async function getLWAToken(clientId: string, clientSecret: string, refreshToken: string): Promise<string> {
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
  
  const data = await response.json() as { access_token: string };
  return data.access_token;
}

async function testMarketplaceParticipations(accessToken: string, region: string): Promise<void> {
  console.log('\n📋 Testing getMarketplaceParticipations...');
  console.log('─'.repeat(60));
  
  // Map region to endpoint
  const regionMap: Record<string, string> = {
    'us-east-1': 'na', 'us-east-2': 'na', 'us-west-1': 'na', 'us-west-2': 'na', 'ca-central-1': 'na',
    'eu-west-1': 'eu', 'eu-west-2': 'eu', 'eu-west-3': 'eu', 'eu-central-1': 'eu',
    'ap-southeast-1': 'fe', 'ap-southeast-2': 'fe', 'ap-northeast-1': 'fe', 'ap-south-1': 'fe',
  };
  
  const geoCode = regionMap[region.toLowerCase()] || (['na', 'eu', 'fe'].includes(region.toLowerCase()) ? region.toLowerCase() : 'na');
  const baseUrl = `https://sellingpartnerapi-${geoCode}.amazon.com`;
  const url = `${baseUrl}/sellers/v1/marketplaceParticipations`;
  
  console.log(`URL: ${url}`);
  
  const headers = {
    'x-amz-access-token': accessToken,
    'Authorization': `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };
  
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers,
    });
    
    const responseText = await response.text();
    let responseBody: any = null;
    
    try {
      responseBody = JSON.parse(responseText);
    } catch {
      responseBody = { raw: responseText };
    }
    
    console.log(`Status: ${response.status} ${response.statusText}`);
    console.log(`Response:`, JSON.stringify(responseBody, null, 2));
    
    if (response.ok) {
      console.log('✅ Marketplace participations check succeeded');
      if (responseBody.payload) {
        console.log(`   Found ${responseBody.payload.length || 0} marketplace participations`);
      }
    } else {
      console.log('❌ Marketplace participations check failed');
      if (response.status === 403) {
        console.log('   ⚠️  This confirms the application lacks permissions');
      }
    }
  } catch (error) {
    console.log('❌ Request failed:', error instanceof Error ? error.message : 'Unknown error');
  }
}

async function testOrdersWithDifferentHeaders(accessToken: string, region: string, marketplaceIds: string[]): Promise<void> {
  console.log('\n📦 Testing Orders API with different header combinations...');
  console.log('─'.repeat(60));
  
  const regionMap: Record<string, string> = {
    'us-east-1': 'na', 'us-east-2': 'na', 'us-west-1': 'na', 'us-west-2': 'na', 'ca-central-1': 'na',
    'eu-west-1': 'eu', 'eu-west-2': 'eu', 'eu-west-3': 'eu', 'eu-central-1': 'eu',
    'ap-southeast-1': 'fe', 'ap-southeast-2': 'fe', 'ap-northeast-1': 'fe', 'ap-south-1': 'fe',
  };
  
  const geoCode = regionMap[region.toLowerCase()] || (['na', 'eu', 'fe'].includes(region.toLowerCase()) ? region.toLowerCase() : 'na');
  const baseUrl = `https://sellingpartnerapi-${geoCode}.amazon.com`;
  const url = new URL(`${baseUrl}/orders/v0/orders`);
  
  const since = new Date();
  since.setDate(since.getDate() - 7);
  url.searchParams.set('MarketplaceIds', marketplaceIds.join(','));
  url.searchParams.set('CreatedAfter', since.toISOString());
  url.searchParams.set('MaxResultsPerPage', '1');
  
  const headerCombinations = [
    { name: 'Only x-amz-access-token', headers: { 'x-amz-access-token': accessToken } },
    { name: 'Only Authorization Bearer', headers: { 'Authorization': `Bearer ${accessToken}` } },
    { name: 'Both headers', headers: { 'x-amz-access-token': accessToken, 'Authorization': `Bearer ${accessToken}` } },
    { name: 'Both + Content-Type', headers: { 'x-amz-access-token': accessToken, 'Authorization': `Bearer ${accessToken}`, 'Content-Type': 'application/json' } },
  ];
  
  for (const combo of headerCombinations) {
    console.log(`\n  Testing: ${combo.name}`);
    try {
      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: combo.headers,
      });
      
      const responseText = await response.text();
      let responseBody: any = null;
      
      try {
        responseBody = JSON.parse(responseText);
      } catch {
        responseBody = { raw: responseText.substring(0, 200) };
      }
      
      console.log(`    Status: ${response.status}`);
      if (response.ok) {
        console.log(`    ✅ SUCCESS with ${combo.name}!`);
        break;
      } else {
        const errorMsg = responseBody.errors?.[0]?.message || responseBody.message || 'Unknown error';
        console.log(`    ❌ Failed: ${errorMsg.substring(0, 100)}`);
      }
    } catch (error) {
      console.log(`    ❌ Error: ${error instanceof Error ? error.message : 'Unknown'}`);
    }
  }
}

async function testDifferentEndpoints(accessToken: string, marketplaceIds: string[]): Promise<void> {
  console.log('\n🌐 Testing different endpoint formats...');
  console.log('─'.repeat(60));
  
  const since = new Date();
  since.setDate(since.getDate() - 7);
  
  const endpoints = [
    'https://sellingpartnerapi-na.amazon.com',
    'https://sellingpartnerapi-us.amazon.com',
    'https://sellingpartnerapi.amazon.com',
  ];
  
  const headers = {
    'x-amz-access-token': accessToken,
    'Authorization': `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };
  
  for (const baseUrl of endpoints) {
    console.log(`\n  Testing: ${baseUrl}`);
    const url = `${baseUrl}/orders/v0/orders?MarketplaceIds=${marketplaceIds.join(',')}&CreatedAfter=${since.toISOString()}&MaxResultsPerPage=1`;
    
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers,
      });
      
      console.log(`    Status: ${response.status}`);
      if (response.ok) {
        console.log(`    ✅ SUCCESS with ${baseUrl}!`);
        break;
      } else {
        const responseText = await response.text();
        let responseBody: any = null;
        try {
          responseBody = JSON.parse(responseText);
        } catch {
          responseBody = { raw: responseText.substring(0, 100) };
        }
        const errorMsg = responseBody.errors?.[0]?.message || responseBody.message || 'Unknown error';
        console.log(`    ❌ Failed: ${errorMsg.substring(0, 80)}`);
      }
    } catch (error) {
      console.log(`    ❌ Error: ${error instanceof Error ? error.message : 'Unknown'}`);
    }
  }
}

async function main() {
  console.log('\n🔍 Amazon SP-API Deep Diagnosis');
  console.log('='.repeat(60));
  
  try {
    const config = loadConfig();
    initDatabase(config.databaseUrl);
    
    const dbCredentials = await loadCredentialsFromDB();
    
    if (dbCredentials.amazonStores.length === 0) {
      console.log('❌ No Amazon stores found');
      return;
    }
    
    const store = dbCredentials.amazonStores[0];
    console.log(`\nStore: ${store.name} (${store.code})`);
    console.log(`Region: ${store.region}`);
    console.log(`Marketplace IDs: ${store.marketplaceIds.join(', ')}`);
    
    const envPrefix = store.credentialsEnvPrefix;
    const clientId = process.env[`${envPrefix}_CLIENT_ID`];
    const clientSecret = process.env[`${envPrefix}_CLIENT_SECRET`];
    const refreshToken = process.env[`${envPrefix}_REFRESH_TOKEN`];
    
    if (!clientId || !clientSecret || !refreshToken) {
      console.log('❌ Missing credentials');
      return;
    }
    
    // Step 1: Get token
    console.log('\n🔐 Step 1: Getting LWA Token...');
    const accessToken = await getLWAToken(clientId, clientSecret, refreshToken);
    console.log('✅ Token obtained');
    
    // Step 2: Test marketplace participations
    await testMarketplaceParticipations(accessToken, store.region);
    
    // Step 3: Test orders with different headers
    await testOrdersWithDifferentHeaders(accessToken, store.region, store.marketplaceIds);
    
    // Step 4: Test different endpoints
    await testDifferentEndpoints(accessToken, store.marketplaceIds);
    
    console.log('\n' + '='.repeat(60));
    console.log('✅ Diagnosis Complete');
    console.log('='.repeat(60) + '\n');
    
  } catch (error) {
    console.error('\n❌ Diagnosis failed:', error);
    process.exit(1);
  }
}

main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});

