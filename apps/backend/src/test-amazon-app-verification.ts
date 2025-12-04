/**
 * Amazon Application Verification
 * 
 * Verifies that the refresh token matches the client ID and checks
 * if there are any application-level issues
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

async function verifyTokenClientMatch(clientId: string, clientSecret: string, refreshToken: string): Promise<boolean> {
  console.log('\n🔍 Verifying Token-Client Match');
  console.log('─'.repeat(60));
  
  try {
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
    
    if (response.ok) {
      const data = await response.json();
      console.log('✅ Token generation successful');
      console.log(`   Token type: ${data.token_type}`);
      console.log(`   Expires in: ${data.expires_in} seconds`);
      console.log(`   Access token length: ${data.access_token.length} characters`);
      
      // Check if refresh token was returned (indicates it's still valid)
      if (data.refresh_token) {
        console.log('   ⚠️  New refresh token returned - original may be expiring');
      }
      
      return true;
    } else {
      const errorText = await response.text();
      console.log('❌ Token generation failed');
      console.log(`   Status: ${response.status}`);
      console.log(`   Error: ${errorText}`);
      
      // Parse error to see if it's a client/refresh token mismatch
      try {
        const errorData = JSON.parse(errorText);
        if (errorData.error === 'invalid_grant' || errorData.error === 'invalid_client') {
          console.log('\n   ⚠️  This suggests:');
          console.log('      - Refresh token doesn\'t belong to this client ID');
          console.log('      - Client ID/Secret mismatch');
          console.log('      - Refresh token is revoked or expired');
        }
      } catch {
        // Not JSON, ignore
      }
      
      return false;
    }
  } catch (error) {
    console.log('❌ Request failed:', error instanceof Error ? error.message : 'Unknown error');
    return false;
  }
}

async function testMinimalRequest(accessToken: string): Promise<void> {
  console.log('\n🧪 Testing Minimal Request');
  console.log('─'.repeat(60));
  
  // Try the simplest possible request - get marketplace participations
  // This doesn't require any query parameters
  const url = 'https://sellingpartnerapi-na.amazon.com/sellers/v1/marketplaceParticipations';
  
  const headers = {
    'x-amz-access-token': accessToken,
  };
  
  console.log(`URL: ${url}`);
  console.log(`Headers: x-amz-access-token only`);
  
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers,
    });
    
    console.log(`Status: ${response.status} ${response.statusText}`);
    
    const responseText = await response.text();
    let responseBody: any = null;
    
    try {
      responseBody = JSON.parse(responseText);
    } catch {
      responseBody = { raw: responseText };
    }
    
    if (response.ok) {
      console.log('✅ Minimal request succeeded!');
      console.log('   This means the token works, but Orders API may need specific permissions');
      console.log('Response:', JSON.stringify(responseBody, null, 2));
    } else {
      console.log('❌ Minimal request also failed');
      console.log('   This confirms the application lacks ALL SP-API permissions');
      console.log('Response:', JSON.stringify(responseBody, null, 2));
    }
  } catch (error) {
    console.log('❌ Request failed:', error instanceof Error ? error.message : 'Unknown error');
  }
}

async function checkApplicationInfo(clientId: string): Promise<void> {
  console.log('\n📋 Application Information');
  console.log('─'.repeat(60));
  
  console.log(`Client ID: ${clientId}`);
  console.log(`Client ID Format: ${clientId.startsWith('amzn1.application-oa2-client.') ? '✅ Valid format' : '⚠️  Unexpected format'}`);
  
  // Extract application identifier from client ID
  const appId = clientId.replace('amzn1.application-oa2-client.', '');
  console.log(`Application ID: ${appId}`);
  
  console.log('\n💡 To verify application status:');
  console.log('   1. Go to https://sellercentral.amazon.com');
  console.log('   2. Navigate to Apps & Services > Develop Apps');
  console.log('   3. Find application with Client ID:', clientId);
  console.log('   4. Check:');
  console.log('      - Application status (should be Active)');
  console.log('      - API Access (Orders API should be enabled)');
  console.log('      - IAM Role ARN (should be authorized)');
  console.log('      - Refresh token (should match the one in database)');
}

async function main() {
  console.log('\n🔬 Amazon Application Verification');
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
    
    const envPrefix = store.credentialsEnvPrefix;
    const clientId = process.env[`${envPrefix}_CLIENT_ID`];
    const clientSecret = process.env[`${envPrefix}_CLIENT_SECRET`];
    const refreshToken = process.env[`${envPrefix}_REFRESH_TOKEN`];
    
    if (!clientId || !clientSecret || !refreshToken) {
      console.log('❌ Missing credentials');
      return;
    }
    
    // Step 1: Verify token-client match
    const tokenValid = await verifyTokenClientMatch(clientId, clientSecret, refreshToken);
    
    if (!tokenValid) {
      console.log('\n❌ Token generation failed - credentials may be mismatched');
      return;
    }
    
    // Step 2: Get access token
    console.log('\n🔐 Getting Access Token...');
    const tokenResponse = await fetch('https://api.amazon.com/auth/o2/token', {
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
    
    const tokenData = await tokenResponse.json() as { access_token: string };
    const accessToken = tokenData.access_token;
    console.log('✅ Access token obtained');
    
    // Step 3: Test minimal request
    await testMinimalRequest(accessToken);
    
    // Step 4: Application info
    await checkApplicationInfo(clientId);
    
    console.log('\n' + '='.repeat(60));
    console.log('✅ Verification Complete');
    console.log('='.repeat(60) + '\n');
    
  } catch (error) {
    console.error('\n❌ Verification failed:', error);
    process.exit(1);
  }
}

main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});

