/**
 * Connection Test Utilities
 * 
 * Tests API connections for each provider type to verify credentials are working.
 */

import fetch from 'node-fetch';
import { decryptCredentials } from './encryption.js';
import { logger } from './logger.js';

export interface ConnectionTestResult {
  connected: boolean;
  error?: string;
  lastChecked?: Date;
}

/**
 * Test WooCommerce connection
 */
export async function testWooCommerceConnection(
  baseUrl: string,
  consumerKey: string,
  consumerSecret: string
): Promise<ConnectionTestResult> {
  try {
    const url = `${baseUrl}/wp-json/wc/v3/system_status`;
    const auth = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64');
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      timeout: 10000, // 10 second timeout
    } as any);

    if (response.ok) {
      return { connected: true, lastChecked: new Date() };
    } else if (response.status === 401) {
      return { connected: false, error: 'Invalid credentials', lastChecked: new Date() };
    } else {
      return { connected: false, error: `HTTP ${response.status}`, lastChecked: new Date() };
    }
  } catch (error) {
    return {
      connected: false,
      error: error instanceof Error ? error.message : 'Connection failed',
      lastChecked: new Date(),
    };
  }
}

/**
 * Test Shopify connection
 */
export async function testShopifyConnection(
  shop: string,
  accessToken: string
): Promise<ConnectionTestResult> {
  try {
    const shopDomain = shop.replace(/\.myshopify\.com$/, '').replace(/^https?:\/\//, '');
    const url = `https://${shopDomain}.myshopify.com/admin/api/2024-01/shop.json`;
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'X-Shopify-Access-Token': accessToken,
        'Content-Type': 'application/json',
      },
      timeout: 10000,
    } as any);

    if (response.ok) {
      return { connected: true, lastChecked: new Date() };
    } else if (response.status === 401) {
      return { connected: false, error: 'Invalid access token', lastChecked: new Date() };
    } else {
      return { connected: false, error: `HTTP ${response.status}`, lastChecked: new Date() };
    }
  } catch (error) {
    return {
      connected: false,
      error: error instanceof Error ? error.message : 'Connection failed',
      lastChecked: new Date(),
    };
  }
}

/**
 * Test Walmart connection
 */
export async function testWalmartConnection(
  clientId: string,
  clientSecret: string,
  environment: 'sandbox' | 'production' = 'production'
): Promise<ConnectionTestResult> {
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
      timeout: 10000,
    } as any);

    if (response.ok) {
      return { connected: true, lastChecked: new Date() };
    } else if (response.status === 401) {
      return { connected: false, error: 'Invalid credentials', lastChecked: new Date() };
    } else {
      return { connected: false, error: `HTTP ${response.status}`, lastChecked: new Date() };
    }
  } catch (error) {
    return {
      connected: false,
      error: error instanceof Error ? error.message : 'Connection failed',
      lastChecked: new Date(),
    };
  }
}

/**
 * Test Amazon connection
 */
export async function testAmazonConnection(
  clientId: string,
  clientSecret: string,
  refreshToken: string
): Promise<ConnectionTestResult> {
  try {
    // Test by attempting to refresh the token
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
      timeout: 10000,
    } as any);

    if (response.ok) {
      return { connected: true, lastChecked: new Date() };
    } else if (response.status === 401) {
      return { connected: false, error: 'Invalid credentials', lastChecked: new Date() };
    } else {
      return { connected: false, error: `HTTP ${response.status}`, lastChecked: new Date() };
    }
  } catch (error) {
    return {
      connected: false,
      error: error instanceof Error ? error.message : 'Connection failed',
      lastChecked: new Date(),
    };
  }
}

/**
 * Test Shippo connection
 */
export async function testShippoConnection(apiKey: string): Promise<ConnectionTestResult> {
  try {
    const url = 'https://api.goshippo.com/addresses';
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': `ShippoToken ${apiKey}`,
        'Content-Type': 'application/json',
      },
      timeout: 10000,
    } as any);

    if (response.ok || response.status === 400) {
      // 400 might mean invalid request but connection works
      return { connected: true, lastChecked: new Date() };
    } else if (response.status === 401) {
      return { connected: false, error: 'Invalid API key', lastChecked: new Date() };
    } else {
      return { connected: false, error: `HTTP ${response.status}`, lastChecked: new Date() };
    }
  } catch (error) {
    return {
      connected: false,
      error: error instanceof Error ? error.message : 'Connection failed',
      lastChecked: new Date(),
    };
  }
}

/**
 * Test Stripe connection
 */
export async function testStripeConnection(apiKey: string): Promise<ConnectionTestResult> {
  try {
    const url = 'https://api.stripe.com/v1/account';
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      timeout: 10000,
    } as any);

    if (response.ok) {
      return { connected: true, lastChecked: new Date() };
    } else if (response.status === 401) {
      return { connected: false, error: 'Invalid API key', lastChecked: new Date() };
    } else {
      return { connected: false, error: `HTTP ${response.status}`, lastChecked: new Date() };
    }
  } catch (error) {
    return {
      connected: false,
      error: error instanceof Error ? error.message : 'Connection failed',
      lastChecked: new Date(),
    };
  }
}

/**
 * Test Hetzner Cloud connection
 */
export async function testHetznerConnection(apiToken: string): Promise<ConnectionTestResult> {
  try {
    const url = 'https://api.hetzner.cloud/v1/servers';
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiToken}`,
        'Content-Type': 'application/json',
      },
      timeout: 10000,
    } as any);

    if (response.ok) {
      return { connected: true, lastChecked: new Date() };
    } else if (response.status === 401 || response.status === 403) {
      return { connected: false, error: 'Invalid API token', lastChecked: new Date() };
    } else {
      return { connected: false, error: `HTTP ${response.status}`, lastChecked: new Date() };
    }
  } catch (error) {
    return {
      connected: false,
      error: error instanceof Error ? error.message : 'Connection failed',
      lastChecked: new Date(),
    };
  }
}

/**
 * Test connection for a credential
 */
export async function testCredentialConnection(
  providerType: string,
  credentials: Record<string, unknown>,
  metadata: Record<string, unknown> | null
): Promise<ConnectionTestResult> {
  try {
    switch (providerType) {
      case 'woocommerce': {
        const baseUrl = (metadata?.baseUrl as string) || '';
        const consumerKey = (credentials.consumerKey as string) || '';
        const consumerSecret = (credentials.consumerSecret as string) || '';
        return testWooCommerceConnection(baseUrl, consumerKey, consumerSecret);
      }
      
      case 'shopify': {
        const shop = (metadata?.shop as string) || '';
        const accessToken = (credentials.accessToken as string) || '';
        return testShopifyConnection(shop, accessToken);
      }
      
      case 'walmart': {
        const clientId = (credentials.clientId as string) || '';
        const clientSecret = (credentials.clientSecret as string) || '';
        const environment = ((metadata?.environment as string) || 'production') as 'sandbox' | 'production';
        return testWalmartConnection(clientId, clientSecret, environment);
      }
      
      case 'amazon': {
        const clientId = (credentials.clientId as string) || '';
        const clientSecret = (credentials.clientSecret as string) || '';
        const refreshToken = (credentials.refreshToken as string) || '';
        return testAmazonConnection(clientId, clientSecret, refreshToken);
      }
      
      case 'shippo': {
        const apiKey = (credentials.apiKey as string) || '';
        return testShippoConnection(apiKey);
      }
      
      case 'stripe': {
        const apiKey = (credentials.apiKey as string) || '';
        return testStripeConnection(apiKey);
      }
      
      case 'hetzner': {
        const apiToken = (credentials.apiToken as string) || '';
        return testHetznerConnection(apiToken);
      }
      
      default:
        return { connected: false, error: 'Unknown provider type', lastChecked: new Date() };
    }
  } catch (error) {
    return {
      connected: false,
      error: error instanceof Error ? error.message : 'Test failed',
      lastChecked: new Date(),
    };
  }
}

