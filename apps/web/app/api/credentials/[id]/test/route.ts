/**
 * Credentials Connection Test API Route
 * POST /api/credentials/[id]/test - Test connection for a credential
 */

import { NextRequest, NextResponse } from 'next/server';
import { queryOne } from '@/lib/db';
import { protectAPI } from '../../../middleware';
import { decryptCredentials } from '@/lib/encryption';

async function testWooCommerceConnection(
  baseUrl: string,
  consumerKey: string,
  consumerSecret: string
): Promise<{ connected: boolean; error?: string }> {
  try {
    const url = `${baseUrl}/wp-json/wc/v3/system_status`;
    const auth = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64');
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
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
    const shopDomain = shop.replace(/\.myshopify\.com$/, '').replace(/^https?:\/\//, '');
    const url = `https://${shopDomain}.myshopify.com/admin/api/2024-01/shop.json`;
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'X-Shopify-Access-Token': accessToken,
        'Content-Type': 'application/json',
      },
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
        'Accept': 'application/json',
      },
      body: 'grant_type=client_credentials',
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

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  // Protect API route
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const id = parseInt(params.id);

    if (isNaN(id)) {
      return NextResponse.json(
        { success: false, error: 'Invalid credential ID' },
        { status: 400 }
      );
    }

    const credential = await queryOne<{
      id: number;
      providerType: string;
      encryptedData: string;
      metadata: Record<string, unknown> | null;
    }>(
      `SELECT 
        id, provider_type as "providerType",
        encrypted_data as "encryptedData", metadata
      FROM credentials
      WHERE id = $1`,
      [id]
    );

    if (!credential) {
      return NextResponse.json(
        { success: false, error: 'Credential not found' },
        { status: 404 }
      );
    }

    // Decrypt credentials
    const decrypted = await decryptCredentials(credential.encryptedData);

    // Test connection based on provider type
    let result: { connected: boolean; error?: string };

    switch (credential.providerType) {
      case 'woocommerce': {
        const baseUrl = (credential.metadata?.baseUrl as string) || '';
        const consumerKey = (decrypted.consumerKey as string) || '';
        const consumerSecret = (decrypted.consumerSecret as string) || '';
        result = await testWooCommerceConnection(baseUrl, consumerKey, consumerSecret);
        break;
      }
      
      case 'shopify': {
        const shop = (credential.metadata?.shop as string) || '';
        const accessToken = (decrypted.accessToken as string) || '';
        result = await testShopifyConnection(shop, accessToken);
        break;
      }
      
      case 'walmart': {
        const clientId = (decrypted.clientId as string) || '';
        const clientSecret = (decrypted.clientSecret as string) || '';
        const environment = ((credential.metadata?.environment as string) || 'production') as 'sandbox' | 'production';
        result = await testWalmartConnection(clientId, clientSecret, environment);
        break;
      }
      
      case 'amazon': {
        const clientId = (decrypted.clientId as string) || '';
        const clientSecret = (decrypted.clientSecret as string) || '';
        const refreshToken = (decrypted.refreshToken as string) || '';
        result = await testAmazonConnection(clientId, clientSecret, refreshToken);
        break;
      }
      
      case 'shippo': {
        const apiKey = (decrypted.apiKey as string) || '';
        result = await testShippoConnection(apiKey);
        break;
      }
      
      case 'stripe': {
        const apiKey = (decrypted.apiKey as string) || '';
        result = await testStripeConnection(apiKey);
        break;
      }
      
      default:
        result = { connected: false, error: 'Unknown provider type' };
    }

    return NextResponse.json({
      success: true,
      data: {
        ...result,
        lastChecked: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error('Error testing connection:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to test connection',
      },
      { status: 500 }
    );
  }
}

