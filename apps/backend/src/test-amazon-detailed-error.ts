/**
 * Detailed Amazon Error Analysis
 * 
 * Captures and analyzes the complete error response from Amazon SP-API
 * to identify any additional diagnostic information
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

async function analyzeErrorResponse(accessToken: string, region: string, marketplaceIds: string[]): Promise<void> {
  console.log('\n🔍 Detailed Error Analysis');
  console.log('='.repeat(60));
  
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
  
  const headers = {
    'x-amz-access-token': accessToken,
    'Authorization': `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    'User-Agent': 'SalesDataSync/1.0 (Language=TypeScript)',
  };
  
  console.log('\n📤 Request Details:');
  console.log(`   Method: GET`);
  console.log(`   URL: ${url.toString()}`);
  console.log(`   Headers:`);
  Object.entries(headers).forEach(([key, value]) => {
    if (key === 'x-amz-access-token' || key === 'Authorization') {
      console.log(`     ${key}: ${(value as string).substring(0, 50)}...`);
    } else {
      console.log(`     ${key}: ${value}`);
    }
  });
  
  try {
    const response = await fetch(url.toString(), {
      method: 'GET',
      headers,
    });
    
    console.log('\n📥 Response Details:');
    console.log(`   Status: ${response.status} ${response.statusText}`);
    console.log(`   Status Code: ${response.status}`);
    
    console.log('\n   Response Headers:');
    const responseHeaders = Object.fromEntries(response.headers.entries());
    Object.entries(responseHeaders).forEach(([key, value]) => {
      console.log(`     ${key}: ${value}`);
    });
    
    const responseText = await response.text();
    console.log(`\n   Response Body Length: ${responseText.length} bytes`);
    console.log(`   Response Body:`);
    
    let responseBody: any = null;
    try {
      responseBody = JSON.parse(responseText);
      console.log(JSON.stringify(responseBody, null, 2));
      
      // Analyze error structure
      if (responseBody.errors && Array.isArray(responseBody.errors)) {
        console.log('\n   Error Analysis:');
        responseBody.errors.forEach((error: any, index: number) => {
          console.log(`\n   Error ${index + 1}:`);
          console.log(`     Code: ${error.code || 'N/A'}`);
          console.log(`     Message: ${error.message || 'N/A'}`);
          console.log(`     Details: ${error.details || 'N/A'}`);
          if (error.code === 'Unauthorized') {
            console.log(`\n     ⚠️  Unauthorized Error - Possible Causes:`);
            console.log(`       1. Application doesn't have Orders API permissions`);
            console.log(`       2. Refresh token is from different application`);
            console.log(`       3. Application needs to be re-authorized in Seller Central`);
            console.log(`       4. IAM role not authorized in Seller Central`);
            console.log(`       5. Application status is not active`);
          }
        });
      }
    } catch {
      console.log(responseText.substring(0, 1000));
    }
    
    // Check for specific error indicators
    console.log('\n🔍 Diagnostic Checks:');
    
    if (response.status === 403) {
      console.log('   ❌ 403 Forbidden - Access denied');
      if (responseHeaders['x-amzn-errortype']) {
        console.log(`   Error Type: ${responseHeaders['x-amzn-errortype']}`);
      }
      if (responseHeaders['x-amzn-requestid']) {
        console.log(`   Request ID: ${responseHeaders['x-amzn-requestid']}`);
        console.log(`   💡 Use this Request ID when contacting Amazon support`);
      }
    }
    
    // Check if token appears valid
    if (accessToken && accessToken.length > 50) {
      console.log('   ✅ Access token format appears valid (length > 50)');
    } else {
      console.log('   ❌ Access token appears invalid (too short)');
    }
    
    // Check endpoint
    console.log(`   ✅ Endpoint format: ${baseUrl} (correct)`);
    console.log(`   ✅ Geographic code: ${geoCode} (from region: ${region})`);
    
  } catch (error) {
    console.log('\n❌ Request failed with exception:');
    console.log(`   Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    if (error instanceof Error && error.stack) {
      console.log(`   Stack: ${error.stack}`);
    }
  }
}

async function checkTokenInfo(accessToken: string): Promise<void> {
  console.log('\n🔐 Token Analysis');
  console.log('─'.repeat(60));
  
  // Basic token analysis
  console.log(`Token Length: ${accessToken.length} characters`);
  console.log(`Token Prefix: ${accessToken.substring(0, 10)}...`);
  console.log(`Token Format: ${accessToken.startsWith('Atza|') ? '✅ Valid LWA token format' : '⚠️  Unexpected format'}`);
  
  // Try to decode JWT if it's a JWT (though LWA tokens are usually opaque)
  if (accessToken.includes('.')) {
    const parts = accessToken.split('.');
    if (parts.length === 3) {
      console.log('   Token appears to be JWT format');
      try {
        // Decode header (base64)
        const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString());
        console.log(`   JWT Header:`, JSON.stringify(header, null, 2));
      } catch {
        // Not a standard JWT
      }
    }
  }
}

async function main() {
  console.log('\n🔬 Amazon SP-API Detailed Error Analysis');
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
    
    console.log(`\nClient ID: ${clientId.substring(0, 30)}...`);
    console.log(`Has Refresh Token: ✅`);
    
    // Get token
    console.log('\n🔐 Getting LWA Token...');
    const accessToken = await getLWAToken(clientId, clientSecret, refreshToken);
    console.log('✅ Token obtained');
    
    // Analyze token
    await checkTokenInfo(accessToken);
    
    // Analyze error response
    await analyzeErrorResponse(accessToken, store.region, store.marketplaceIds);
    
    console.log('\n' + '='.repeat(60));
    console.log('✅ Analysis Complete');
    console.log('='.repeat(60) + '\n');
    
  } catch (error) {
    console.error('\n❌ Analysis failed:', error);
    process.exit(1);
  }
}

main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});

