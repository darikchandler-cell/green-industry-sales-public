/**
 * Check Connection Status for All Credentials
 * 
 * This script tests the connection status for all active credentials
 * 
 * Usage: NEON_DATABASE_URL=your-url CREDENTIALS_ENCRYPTION_KEY=your-key tsx scripts/check-all-connections.ts
 */

import { initDatabase, query } from '../lib/db';
import { decryptCredentials } from '../lib/encryption';

interface Credential {
  id: number;
  providerType: string;
  name: string;
  code: string;
  encryptedData: string;
  metadata: Record<string, unknown> | null;
  isActive: boolean;
}

async function testWooCommerceConnection(
  baseUrl: string,
  consumerKey: string,
  consumerSecret: string
): Promise<{ connected: boolean; error?: string }> {
  try {
    const cleanUrl = baseUrl.replace(/\/$/, '');
    const url = `${cleanUrl}/wp-json/wc/v3/orders?per_page=1`;
    const auth = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64');
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(10000), // 10 second timeout
    });

    if (response.ok) {
      return { connected: true };
    } else if (response.status === 401) {
      return { connected: false, error: 'Invalid credentials' };
    } else {
      return { connected: false, error: `HTTP ${response.status}` };
    }
  } catch (error) {
    return {
      connected: false,
      error: error instanceof Error ? error.message : 'Connection failed',
    };
  }
}

async function testShopifyConnection(
  shop: string,
  accessToken: string
): Promise<{ connected: boolean; error?: string }> {
  try {
    let shopDomain = shop.replace(/\.myshopify\.com$/, '').replace(/^https?:\/\//, '');
    if (!shopDomain.includes('.')) {
      shopDomain = shopDomain;
    }
    const url = `https://${shopDomain}.myshopify.com/admin/api/2024-01/shop.json`;
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'X-Shopify-Access-Token': accessToken,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (response.ok) {
      return { connected: true };
    } else if (response.status === 401) {
      return { connected: false, error: 'Invalid access token' };
    } else {
      return { connected: false, error: `HTTP ${response.status}` };
    }
  } catch (error) {
    return {
      connected: false,
      error: error instanceof Error ? error.message : 'Connection failed',
    };
  }
}

async function testWalmartConnection(
  clientId: string,
  clientSecret: string,
  environment: 'sandbox' | 'production' = 'production'
): Promise<{ connected: boolean; error?: string }> {
  try {
    const baseUrl = environment === 'sandbox'
      ? 'https://sandbox.walmartapis.com'
      : 'https://marketplace.walmartapis.com';
    
    const authUrl = `${baseUrl}/v3/token`;
    const auth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    
    const response = await fetch(authUrl, {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'WM_SVC.NAME': 'Walmart Marketplace',
        'WM_QOS.CORRELATION_ID': 'test',
      },
      body: 'grant_type=client_credentials',
      signal: AbortSignal.timeout(10000),
    });

    if (response.ok) {
      return { connected: true };
    } else if (response.status === 401) {
      return { connected: false, error: 'Invalid credentials' };
    } else {
      return { connected: false, error: `HTTP ${response.status}` };
    }
  } catch (error) {
    return {
      connected: false,
      error: error instanceof Error ? error.message : 'Connection failed',
    };
  }
}

async function testAmazonConnection(
  clientId: string,
  clientSecret: string,
  refreshToken: string
): Promise<{ connected: boolean; error?: string }> {
  try {
    const tokenUrl = 'https://api.amazon.com/auth/o2/token';
    
    const params = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
    });

    const response = await fetch(tokenUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
      signal: AbortSignal.timeout(10000),
    });

    if (response.ok) {
      return { connected: true };
    } else if (response.status === 401) {
      return { connected: false, error: 'Invalid credentials' };
    } else {
      return { connected: false, error: `HTTP ${response.status}` };
    }
  } catch (error) {
    return {
      connected: false,
      error: error instanceof Error ? error.message : 'Connection failed',
    };
  }
}

async function testShippoConnection(apiKey: string): Promise<{ connected: boolean; error?: string }> {
  try {
    const url = 'https://api.goshippo.com/addresses';
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': `ShippoToken ${apiKey}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (response.ok || response.status === 400) {
      return { connected: true };
    } else if (response.status === 401) {
      return { connected: false, error: 'Invalid API key' };
    } else {
      return { connected: false, error: `HTTP ${response.status}` };
    }
  } catch (error) {
    return {
      connected: false,
      error: error instanceof Error ? error.message : 'Connection failed',
    };
  }
}

async function testStripeConnection(apiKey: string): Promise<{ connected: boolean; error?: string }> {
  try {
    const url = 'https://api.stripe.com/v1/account';
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (response.ok) {
      return { connected: true };
    } else if (response.status === 401) {
      return { connected: false, error: 'Invalid API key' };
    } else {
      return { connected: false, error: `HTTP ${response.status}` };
    }
  } catch (error) {
    return {
      connected: false,
      error: error instanceof Error ? error.message : 'Connection failed',
    };
  }
}

async function testConnection(credential: Credential): Promise<{ connected: boolean; error?: string }> {
  try {
    const decrypted = await decryptCredentials(credential.encryptedData);

    switch (credential.providerType) {
      case 'woocommerce': {
        const baseUrl = (credential.metadata?.baseUrl as string) || '';
        const consumerKey = (decrypted.consumerKey as string) || '';
        const consumerSecret = (decrypted.consumerSecret as string) || '';
        return await testWooCommerceConnection(baseUrl, consumerKey, consumerSecret);
      }
      
      case 'shopify': {
        const shop = (credential.metadata?.shop as string) || 
                     (credential.metadata?.baseUrl as string)?.replace(/^https?:\/\//, '').replace(/\.myshopify\.com.*$/, '') || '';
        const accessToken = (decrypted.accessToken as string) || '';
        if (!shop) {
          return { connected: false, error: 'Shop domain not configured' };
        }
        return await testShopifyConnection(shop, accessToken);
      }
      
      case 'walmart': {
        const clientId = (decrypted.clientId as string) || '';
        const clientSecret = (decrypted.clientSecret as string) || '';
        const environment = ((credential.metadata?.environment as string) || 'production') as 'sandbox' | 'production';
        return await testWalmartConnection(clientId, clientSecret, environment);
      }
      
      case 'amazon': {
        const clientId = (decrypted.clientId as string) || '';
        const clientSecret = (decrypted.clientSecret as string) || '';
        const refreshToken = (decrypted.refreshToken as string) || '';
        return await testAmazonConnection(clientId, clientSecret, refreshToken);
      }
      
      case 'shippo': {
        const apiKey = (decrypted.apiKey as string) || '';
        return await testShippoConnection(apiKey);
      }
      
      case 'stripe': {
        const apiKey = (decrypted.apiKey as string) || '';
        return await testStripeConnection(apiKey);
      }
      
      default:
        return { connected: false, error: 'Unknown provider type' };
    }
  } catch (error) {
    return {
      connected: false,
      error: error instanceof Error ? error.message : 'Failed to test connection',
    };
  }
}

async function main() {
  console.log('🔍 Checking Connection Status for All Credentials\n');
  console.log('='.repeat(80));

  const dbUrl = process.env.NEON_DATABASE_URL;
  const encryptionKey = process.env.CREDENTIALS_ENCRYPTION_KEY;

  if (!dbUrl) {
    console.error('❌ NEON_DATABASE_URL environment variable is required');
    process.exit(1);
  }

  if (!encryptionKey) {
    console.error('❌ CREDENTIALS_ENCRYPTION_KEY environment variable is required');
    process.exit(1);
  }

  initDatabase(dbUrl);

  // Get all active credentials
  const credentials = await query<Credential>(
    `SELECT 
      id, provider_type as "providerType", name, code,
      encrypted_data as "encryptedData", metadata, is_active as "isActive"
    FROM credentials
    WHERE is_active = true
    ORDER BY provider_type, name`
  );

  console.log(`\nFound ${credentials.length} active credentials\n`);

  if (credentials.length === 0) {
    console.log('No active credentials to test.');
    process.exit(0);
  }

  // Group by provider type
  const grouped = credentials.reduce((acc, cred) => {
    if (!acc[cred.providerType]) {
      acc[cred.providerType] = [];
    }
    acc[cred.providerType].push(cred);
    return acc;
  }, {} as Record<string, Credential[]>);

  let totalConnected = 0;
  let totalFailed = 0;
  const results: Array<{ credential: Credential; status: { connected: boolean; error?: string } }> = [];

  // Test each credential
  for (const [providerType, creds] of Object.entries(grouped)) {
    console.log(`\n📦 ${providerType.toUpperCase()} (${creds.length} credential${creds.length > 1 ? 's' : ''}):`);
    console.log('-'.repeat(80));

    for (const cred of creds) {
      process.stdout.write(`   Testing ${cred.name} (${cred.code})... `);
      
      const status = await testConnection(cred);
      results.push({ credential: cred, status });

      if (status.connected) {
        console.log('✅ CONNECTED');
        totalConnected++;
      } else {
        console.log(`❌ FAILED: ${status.error || 'Unknown error'}`);
        totalFailed++;
      }
    }
  }

  // Summary
  console.log('\n' + '='.repeat(80));
  console.log('\n📊 CONNECTION STATUS SUMMARY\n');
  console.log(`   Total Active Credentials: ${credentials.length}`);
  console.log(`   ✅ Connected: ${totalConnected}`);
  console.log(`   ❌ Failed: ${totalFailed}`);
  console.log(`   📈 Success Rate: ${((totalConnected / credentials.length) * 100).toFixed(1)}%`);

  // Detailed breakdown by provider
  console.log('\n📋 BREAKDOWN BY PROVIDER:\n');
  for (const [providerType, creds] of Object.entries(grouped)) {
    const providerResults = results.filter(r => r.credential.providerType === providerType);
    const connected = providerResults.filter(r => r.status.connected).length;
    const failed = providerResults.filter(r => !r.status.connected).length;
    
    console.log(`   ${providerType.toUpperCase()}:`);
    console.log(`      Total: ${creds.length}`);
    console.log(`      ✅ Connected: ${connected}`);
    console.log(`      ❌ Failed: ${failed}`);
    
    if (failed > 0) {
      console.log(`      Failed Credentials:`);
      providerResults
        .filter(r => !r.status.connected)
        .forEach(r => {
          console.log(`         - ${r.credential.name} (${r.credential.code}): ${r.status.error}`);
        });
    }
    console.log('');
  }

  // Exit with appropriate code
  if (totalFailed === 0) {
    console.log('✅ All credentials are connected!');
    process.exit(0);
  } else {
    console.log(`⚠️  ${totalFailed} credential(s) failed to connect. Check details above.`);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});

