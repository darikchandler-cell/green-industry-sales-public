/**
 * Comprehensive Vendor API Ping Test
 * 
 * Tests Amazon and Walmart API connections with detailed diagnostics.
 * Helps identify authentication issues and required headers/format.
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
import { logger } from './utils/logger.js';

const log = logger.child({ operation: 'vendor_ping_test' });

interface TestResult {
  success: boolean;
  status?: number;
  error?: string;
  responseBody?: any;
  headers?: Record<string, string>;
  requestDetails?: {
    url: string;
    method: string;
    headers: Record<string, string>;
  };
}

/**
 * Test Amazon LWA Token Generation
 */
async function testAmazonLWA(
  clientId: string,
  clientSecret: string,
  refreshToken: string
): Promise<TestResult> {
  console.log('\n🔐 Testing Amazon LWA Token Generation...');
  console.log('─'.repeat(60));
  
  try {
    const url = 'https://api.amazon.com/auth/o2/token';
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
    });
    
    console.log(`URL: ${url}`);
    console.log(`Method: POST`);
    console.log(`Body params: grant_type, refresh_token, client_id, client_secret`);
    
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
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
    
    if (response.ok && responseBody.access_token) {
      console.log('✅ LWA Token obtained successfully');
      return {
        success: true,
        status: response.status,
        responseBody,
      };
    } else {
      console.log('❌ LWA Token generation failed');
      return {
        success: false,
        status: response.status,
        error: responseBody.error_description || responseBody.error || 'Unknown error',
        responseBody,
      };
    }
  } catch (error) {
    console.log('❌ LWA Token request failed');
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Test Amazon SP-API Orders Endpoint
 */
async function testAmazonOrders(
  accessToken: string,
  region: string,
  marketplaceIds: string[],
  useSignatureV4: boolean = false
): Promise<TestResult> {
  console.log(`\n📡 Testing Amazon SP-API Orders Endpoint (${useSignatureV4 ? 'with' : 'without'} AWS Signature V4)...`);
  console.log('─'.repeat(60));
  
  // Map region to endpoint
  const regionMap: Record<string, string> = {
    'us-east-1': 'na',
    'us-east-2': 'na',
    'us-west-1': 'na',
    'us-west-2': 'na',
    'ca-central-1': 'na',
    'eu-west-1': 'eu',
    'eu-west-2': 'eu',
    'eu-west-3': 'eu',
    'eu-central-1': 'eu',
    'ap-southeast-1': 'fe',
    'ap-southeast-2': 'fe',
    'ap-northeast-1': 'fe',
    'ap-south-1': 'fe',
  };
  
  const geoCode = regionMap[region.toLowerCase()] || (['na', 'eu', 'fe'].includes(region.toLowerCase()) ? region.toLowerCase() : 'na');
  const baseUrl = `https://sellingpartnerapi-${geoCode}.amazon.com`;
  const url = new URL(`${baseUrl}/orders/v0/orders`);
  
  // Add query parameters
  url.searchParams.set('MarketplaceIds', marketplaceIds.join(','));
  const since = new Date();
  since.setDate(since.getDate() - 7);
  url.searchParams.set('CreatedAfter', since.toISOString());
  url.searchParams.set('MaxResultsPerPage', '10');
  
  const headers: Record<string, string> = {
    'x-amz-access-token': accessToken,
    'Content-Type': 'application/json',
  };
  
  // Try with Authorization Bearer header as well
  headers['Authorization'] = `Bearer ${accessToken}`;
  
  console.log(`Base URL: ${baseUrl}`);
  console.log(`Full URL: ${url.toString()}`);
  console.log(`Region: ${region} → ${geoCode}`);
  console.log(`Marketplace IDs: ${marketplaceIds.join(', ')}`);
  console.log(`Headers:`, JSON.stringify(headers, null, 2));
  
  try {
    const response = await fetch(url.toString(), {
      method: 'GET',
      headers,
    });
    
    const responseText = await response.text();
    let responseBody: any = null;
    
    try {
      responseBody = JSON.parse(responseText);
    } catch {
      responseBody = { raw: responseText.substring(0, 500) };
    }
    
    console.log(`Status: ${response.status} ${response.statusText}`);
    console.log(`Response Headers:`, Object.fromEntries(response.headers.entries()));
    console.log(`Response Body:`, JSON.stringify(responseBody, null, 2));
    
    if (response.ok) {
      console.log('✅ Amazon Orders API call succeeded');
      return {
        success: true,
        status: response.status,
        responseBody,
        headers: Object.fromEntries(response.headers.entries()),
        requestDetails: {
          url: url.toString(),
          method: 'GET',
          headers,
        },
      };
    } else {
      console.log('❌ Amazon Orders API call failed');
      const errorMsg = responseBody.errors?.[0]?.message || responseBody.message || 'Unknown error';
      return {
        success: false,
        status: response.status,
        error: errorMsg,
        responseBody,
        headers: Object.fromEntries(response.headers.entries()),
        requestDetails: {
          url: url.toString(),
          method: 'GET',
          headers,
        },
      };
    }
  } catch (error) {
    console.log('❌ Amazon Orders API request failed');
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      requestDetails: {
        url: url.toString(),
        method: 'GET',
        headers,
      },
    };
  }
}

/**
 * Test Walmart Token Generation
 */
async function testWalmartToken(
  clientId: string,
  clientSecret: string,
  environment: 'sandbox' | 'production'
): Promise<TestResult> {
  console.log('\n🔐 Testing Walmart Token Generation...');
  console.log('─'.repeat(60));
  
  const baseUrl = environment === 'production'
    ? 'https://marketplace.walmartapis.com'
    : 'https://sandbox.walmartapis.com';
  
  const url = `${baseUrl}/v3/token`;
  const auth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  
  const headers = {
    'Authorization': `Basic ${auth}`,
    'Content-Type': 'application/x-www-form-urlencoded',
    'WM_SVC.NAME': 'Walmart Marketplace',
    'WM_QOS.CORRELATION_ID': `test-${Date.now()}`,
  };
  
  console.log(`URL: ${url}`);
  console.log(`Method: POST`);
  console.log(`Environment: ${environment}`);
  console.log(`Headers:`, JSON.stringify(headers, null, 2));
  
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: 'grant_type=client_credentials',
    });
    
    const responseText = await response.text();
    const contentType = response.headers.get('content-type') || '';
    
    console.log(`Status: ${response.status} ${response.statusText}`);
    console.log(`Content-Type: ${contentType}`);
    console.log(`Response (first 500 chars): ${responseText.substring(0, 500)}`);
    
    let accessToken: string | null = null;
    let responseBody: any = null;
    
    // Handle XML response
    if (contentType.includes('application/xml') || contentType.includes('text/xml') || responseText.trim().startsWith('<')) {
      const tokenMatch = responseText.match(/<accessToken>([^<]+)<\/accessToken>/);
      if (tokenMatch && tokenMatch[1]) {
        accessToken = tokenMatch[1];
        responseBody = { accessToken, format: 'xml' };
      } else {
        responseBody = { raw: responseText, format: 'xml', error: 'Could not extract accessToken' };
      }
    } else {
      // Try JSON
      try {
        responseBody = JSON.parse(responseText);
        accessToken = responseBody.access_token || responseBody.accessToken;
      } catch {
        responseBody = { raw: responseText };
      }
    }
    
    if (response.ok && accessToken) {
      console.log('✅ Walmart Token obtained successfully');
      return {
        success: true,
        status: response.status,
        responseBody: { ...responseBody, accessToken },
      };
    } else {
      console.log('❌ Walmart Token generation failed');
      return {
        success: false,
        status: response.status,
        error: responseBody.error || 'Unknown error',
        responseBody,
      };
    }
  } catch (error) {
    console.log('❌ Walmart Token request failed');
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Test Walmart Orders Endpoint
 */
async function testWalmartOrders(
  accessToken: string,
  environment: 'sandbox' | 'production'
): Promise<TestResult> {
  console.log('\n📡 Testing Walmart Orders Endpoint...');
  console.log('─'.repeat(60));
  
  const baseUrl = environment === 'production'
    ? 'https://marketplace.walmartapis.com'
    : 'https://sandbox.walmartapis.com';
  
  const url = new URL(`${baseUrl}/v3/orders`);
  const since = new Date();
  since.setDate(since.getDate() - 7);
  url.searchParams.set('createdStartDate', since.toISOString());
  url.searchParams.set('limit', '10');
  
  const headers = {
    'WM_SEC.ACCESS_TOKEN': accessToken,
    'WM_SVC.NAME': 'Walmart Marketplace',
    'WM_QOS.CORRELATION_ID': `walmart-${Date.now()}`,
    'Accept': 'application/json',
    'Content-Type': 'application/json',
  };
  
  console.log(`URL: ${url.toString()}`);
  console.log(`Method: GET`);
  console.log(`Headers:`, JSON.stringify(headers, null, 2));
  
  try {
    const response = await fetch(url.toString(), {
      method: 'GET',
      headers,
    });
    
    const responseText = await response.text();
    let responseBody: any = null;
    
    try {
      responseBody = JSON.parse(responseText);
    } catch {
      responseBody = { raw: responseText.substring(0, 500) };
    }
    
    console.log(`Status: ${response.status} ${response.statusText}`);
    console.log(`Response Headers:`, Object.fromEntries(response.headers.entries()));
    console.log(`Response Body:`, JSON.stringify(responseBody, null, 2));
    
    if (response.ok) {
      console.log('✅ Walmart Orders API call succeeded');
      return {
        success: true,
        status: response.status,
        responseBody,
        headers: Object.fromEntries(response.headers.entries()),
        requestDetails: {
          url: url.toString(),
          method: 'GET',
          headers,
        },
      };
    } else {
      console.log('❌ Walmart Orders API call failed');
      return {
        success: false,
        status: response.status,
        error: responseBody.message || responseBody.error || 'Unknown error',
        responseBody,
        headers: Object.fromEntries(response.headers.entries()),
        requestDetails: {
          url: url.toString(),
          method: 'GET',
          headers,
        },
      };
    }
  } catch (error) {
    console.log('❌ Walmart Orders API request failed');
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      requestDetails: {
        url: url.toString(),
        method: 'GET',
        headers,
      },
    };
  }
}

/**
 * Main test function
 */
async function testVendorPing() {
  console.log('\n🧪 Vendor API Ping Test');
  console.log('='.repeat(60));
  
  try {
    // Load config and initialize database
    const config = loadConfig();
    initDatabase(config.databaseUrl);
    
    // Load credentials
    console.log('\n📦 Loading credentials from database...');
    const dbCredentials = await loadCredentialsFromDB();
    
    // Test Amazon
    if (dbCredentials.amazonStores.length > 0) {
      console.log('\n' + '='.repeat(60));
      console.log('🛒 TESTING AMAZON');
      console.log('='.repeat(60));
      
      const store = dbCredentials.amazonStores[0];
      console.log(`\nStore: ${store.name} (${store.code})`);
      console.log(`Region: ${store.region}`);
      console.log(`Marketplace IDs: ${store.marketplaceIds.join(', ')}`);
      
      const envPrefix = store.credentialsEnvPrefix;
      const clientId = process.env[`${envPrefix}_CLIENT_ID`];
      const clientSecret = process.env[`${envPrefix}_CLIENT_SECRET`];
      const refreshToken = process.env[`${envPrefix}_REFRESH_TOKEN`];
      
      if (!clientId || !clientSecret || !refreshToken) {
        console.log('❌ Missing Amazon credentials');
      } else {
        // Test LWA token
        const lwaResult = await testAmazonLWA(clientId, clientSecret, refreshToken);
        
        if (lwaResult.success && lwaResult.responseBody?.access_token) {
          const accessToken = lwaResult.responseBody.access_token;
          
          // Test orders endpoint without AWS Signature V4
          const ordersResult = await testAmazonOrders(
            accessToken,
            store.region,
            store.marketplaceIds,
            false
          );
          
          // If failed, provide diagnostic info
          if (!ordersResult.success) {
            console.log('\n⚠️  Amazon Orders API call failed');
            console.log('   This might indicate:');
            console.log('   1. AWS Signature V4 signing is required');
            console.log('   2. IAM role needs to be configured');
            console.log('   3. Refresh token needs to be regenerated');
            console.log('   4. Application permissions need to be updated');
          }
        }
      }
    } else {
      console.log('\n⚠️  No Amazon stores found');
    }
    
    // Test Walmart
    if (dbCredentials.walmartStores.length > 0) {
      console.log('\n' + '='.repeat(60));
      console.log('🛒 TESTING WALMART');
      console.log('='.repeat(60));
      
      const store = dbCredentials.walmartStores[0];
      console.log(`\nStore: ${store.name} (${store.code})`);
      console.log(`Environment: ${store.environment}`);
      
      // Test token generation
      const tokenResult = await testWalmartToken(
        store.clientId,
        store.clientSecret,
        store.environment
      );
      
      if (tokenResult.success && tokenResult.responseBody?.accessToken) {
        const accessToken = tokenResult.responseBody.accessToken;
        
        // Test orders endpoint
        const ordersResult = await testWalmartOrders(accessToken, store.environment);
        
        if (ordersResult.success) {
          console.log('\n✅ Walmart integration is working correctly');
        }
      }
    } else {
      console.log('\n⚠️  No Walmart stores found');
    }
    
    console.log('\n' + '='.repeat(60));
    console.log('✅ Test Complete');
    console.log('='.repeat(60) + '\n');
    
  } catch (error) {
    console.error('\n❌ Test failed:', error);
    log.error('Test failed', error as Error);
    process.exit(1);
  }
}

// Run the test
testVendorPing().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});

