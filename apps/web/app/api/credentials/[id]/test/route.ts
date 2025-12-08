/**
 * Credentials Connection Test API Route
 * POST /api/credentials/[id]/test - Test connection for a credential
 */

import { NextRequest, NextResponse } from 'next/server';
import { queryOne } from '@/lib/db';
import { protectAPI } from '../../../middleware';
import { decryptCredentials } from '@/lib/encryption';
import { logger } from '@/lib/logger';

async function testWooCommerceConnection(
  baseUrl: string,
  consumerKey: string,
  consumerSecret: string
): Promise<{ connected: boolean; error?: string }> {
  try {
    // Clean baseUrl - remove trailing slash
    const cleanUrl = baseUrl.replace(/\/$/, '');
    const url = `${cleanUrl}/wp-json/wc/v3/orders?per_page=1`;
    const auth = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64');
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
    });

    const responseText = await response.text();
    let errorMessage = '';

    if (response.ok) {
      return { connected: true };
    } else if (response.status === 401) {
      try {
        const errorData = JSON.parse(responseText);
        errorMessage = errorData.message || errorData.code || 'Invalid credentials';
      } catch {
        errorMessage = 'Invalid credentials - authentication failed';
      }
      return { connected: false, error: errorMessage };
    } else {
      try {
        const errorData = JSON.parse(responseText);
        errorMessage = errorData.message || errorData.code || `HTTP ${response.status}`;
      } catch {
        errorMessage = `HTTP ${response.status}: ${responseText.substring(0, 100)}`;
      }
      return { connected: false, error: errorMessage };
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
    // Clean shop domain
    let shopDomain = shop.replace(/\.myshopify\.com$/, '').replace(/^https?:\/\//, '');
    if (!shopDomain.includes('.')) {
      // If it's just the shop name without .myshopify.com, add it
      shopDomain = shopDomain;
    }
    const url = `https://${shopDomain}.myshopify.com/admin/api/2024-01/shop.json`;
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'X-Shopify-Access-Token': accessToken,
        'Content-Type': 'application/json',
      },
    });

    const responseText = await response.text();
    let errorMessage = '';

    if (response.ok) {
      return { connected: true };
    } else if (response.status === 401) {
      try {
        const errorData = JSON.parse(responseText);
        errorMessage = errorData.errors || errorData.message || 'Invalid access token';
      } catch {
        errorMessage = 'Invalid access token - authentication failed';
      }
      return { connected: false, error: errorMessage };
    } else {
      try {
        const errorData = JSON.parse(responseText);
        errorMessage = errorData.errors || errorData.message || `HTTP ${response.status}`;
      } catch {
        errorMessage = `HTTP ${response.status}: ${responseText.substring(0, 100)}`;
      }
      return { connected: false, error: errorMessage };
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
    });

    const responseText = await response.text();
    const contentType = response.headers.get('content-type') || '';
    let errorMessage = '';

    if (response.ok) {
      // Walmart returns XML, check if we got a token
      if (contentType.includes('xml') || responseText.trim().startsWith('<')) {
        const accessTokenMatch = responseText.match(/<accessToken>([^<]+)<\/accessToken>/);
        if (accessTokenMatch && accessTokenMatch[1]) {
          return { connected: true };
        }
        return { connected: false, error: 'Could not extract access token from XML response' };
      }
      // Try JSON as fallback
      try {
        const data = JSON.parse(responseText);
        if (data.access_token || data.accessToken) {
          return { connected: true };
        }
      } catch {
        // Not JSON, but response was OK, assume success
        return { connected: true };
      }
      return { connected: true };
    } else if (response.status === 401) {
      // Try to parse error from XML or JSON
      if (contentType.includes('xml') || responseText.trim().startsWith('<')) {
        const errorMatch = responseText.match(/<error[^>]*>([^<]+)<\/error>/i);
        errorMessage = errorMatch ? errorMatch[1] : 'Invalid credentials - authentication failed';
      } else {
        try {
          const errorData = JSON.parse(responseText);
          errorMessage = errorData.error_description || errorData.error || 'Invalid credentials';
        } catch {
          errorMessage = 'Invalid credentials - authentication failed';
        }
      }
      return { connected: false, error: errorMessage };
    } else {
      // Try to parse error from XML or JSON
      if (contentType.includes('xml') || responseText.trim().startsWith('<')) {
        const errorMatch = responseText.match(/<error[^>]*>([^<]+)<\/error>/i);
        errorMessage = errorMatch ? errorMatch[1] : `HTTP ${response.status}`;
      } else {
        try {
          const errorData = JSON.parse(responseText);
          errorMessage = errorData.error_description || errorData.error || `HTTP ${response.status}`;
        } catch {
          errorMessage = `HTTP ${response.status}: ${responseText.substring(0, 100)}`;
        }
      }
      return { connected: false, error: errorMessage };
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

    const responseText = await response.text();
    let errorMessage = '';

    if (response.ok) {
      return { connected: true };
    } else if (response.status === 401) {
      try {
        const errorData = JSON.parse(responseText);
        errorMessage = errorData.error_description || errorData.error || 'Invalid credentials';
      } catch {
        errorMessage = 'Invalid credentials - authentication failed';
      }
      return { connected: false, error: errorMessage };
    } else {
      try {
        const errorData = JSON.parse(responseText);
        errorMessage = errorData.error_description || errorData.error || `HTTP ${response.status}`;
      } catch {
        errorMessage = `HTTP ${response.status}: ${responseText.substring(0, 100)}`;
      }
      return { connected: false, error: errorMessage };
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

async function testOpenAIConnection(apiKey: string): Promise<{ connected: boolean; error?: string }> {
  try {
    const url = 'https://api.openai.com/v1/models';
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
    });

    if (response.ok) {
      return { connected: true };
    } else if (response.status === 401) {
      return { connected: false, error: 'Invalid API key' };
    } else if (response.status === 429) {
      return { connected: false, error: 'Rate limit exceeded' };
    } else {
      const errorData = await response.json().catch(() => ({}));
      return { connected: false, error: errorData.error?.message || `HTTP ${response.status}` };
    }
  } catch (error) {
    return {
      connected: false,
      error: error instanceof Error ? error.message : 'Connection failed',
    };
  }
}

async function testGroqConnection(apiKey: string): Promise<{ connected: boolean; error?: string }> {
  try {
    const url = 'https://api.groq.com/openai/v1/models';
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
    });

    if (response.ok) {
      return { connected: true };
    } else if (response.status === 401) {
      return { connected: false, error: 'Invalid API key' };
    } else if (response.status === 429) {
      return { connected: false, error: 'Rate limit exceeded' };
    } else {
      const errorData = await response.json().catch(() => ({}));
      return { connected: false, error: errorData.error?.message || `HTTP ${response.status}` };
    }
  } catch (error) {
    return {
      connected: false,
      error: error instanceof Error ? error.message : 'Connection failed',
    };
  }
}

async function testHuggingFaceConnection(apiKey: string): Promise<{ connected: boolean; error?: string }> {
  try {
    const url = 'https://api-inference.huggingface.co/models';
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
    });

    if (response.ok || response.status === 404) {
      // 404 is OK - means API key is valid but endpoint might not exist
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

async function testGeminiConnection(apiKey: string): Promise<{ connected: boolean; error?: string }> {
  try {
    const url = `https://generativelanguage.googleapis.com/v1/models?key=${apiKey}`;
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (response.ok) {
      return { connected: true };
    } else if (response.status === 400) {
      const errorData = await response.json().catch(() => ({}));
      return { connected: false, error: errorData.error?.message || 'Invalid API key' };
    } else if (response.status === 401 || response.status === 403) {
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

async function testHetznerConnection(apiToken: string): Promise<{ connected: boolean; error?: string; details?: { serverCount: number } }> {
  try {
    const url = 'https://api.hetzner.cloud/v1/servers';
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiToken}`,
        'Content-Type': 'application/json',
      },
    });

    if (response.ok) {
      const data = await response.json();
      return { 
        connected: true,
        details: { serverCount: data.servers?.length || 0 }
      };
    } else if (response.status === 401 || response.status === 403) {
      return { connected: false, error: 'Invalid API token' };
    } else {
      const errorData = await response.json().catch(() => ({}));
      return { connected: false, error: errorData.error?.message || `HTTP ${response.status}` };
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
    let decrypted: Record<string, unknown>;
    try {
      decrypted = await decryptCredentials(credential.encryptedData);
    } catch (error) {
      logger.error('Decryption error', error instanceof Error ? error : undefined, {
        context: 'api.credentials.test',
        credentialId: params.id,
      });
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      let userMessage = `Failed to decrypt credentials: ${errorMessage}`;
      
      if (errorMessage.includes('Invalid encryption key') || errorMessage.includes('Unsupported state')) {
        userMessage = 'Encryption key mismatch. Please verify CREDENTIALS_ENCRYPTION_KEY is set correctly in production environment. You may need to re-enter your credentials.';
      }
      
      return NextResponse.json({
        success: false,
        error: userMessage,
      }, { status: 500 });
    }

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
        // Try shop from metadata first, then fall back to baseUrl
        const shop = (credential.metadata?.shop as string) || 
                     (credential.metadata?.baseUrl as string)?.replace(/^https?:\/\//, '').replace(/\.myshopify\.com.*$/, '') || '';
        const accessToken = (decrypted.accessToken as string) || '';
        if (!shop) {
          result = { connected: false, error: 'Shop domain not configured' };
        } else {
          result = await testShopifyConnection(shop, accessToken);
        }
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
      
      case 'openai': {
        const apiKey = (decrypted.apiKey as string) || '';
        result = await testOpenAIConnection(apiKey);
        break;
      }
      
      case 'groq': {
        const apiKey = (decrypted.apiKey as string) || '';
        result = await testGroqConnection(apiKey);
        break;
      }
      
      case 'huggingface': {
        const apiKey = (decrypted.apiKey as string) || '';
        result = await testHuggingFaceConnection(apiKey);
        break;
      }
      
      case 'gemini': {
        const apiKey = (decrypted.apiKey as string) || '';
        result = await testGeminiConnection(apiKey);
        break;
      }
      
      case 'hetzner': {
        const apiToken = (decrypted.apiToken as string) || '';
        result = await testHetznerConnection(apiToken);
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
    logger.error('Error testing connection', error instanceof Error ? error : undefined, {
      context: 'api.credentials.test',
      credentialId: params.id,
    });
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to test connection',
      },
      { status: 500 }
    );
  }
}

