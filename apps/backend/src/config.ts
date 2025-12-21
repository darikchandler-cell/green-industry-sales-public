/**
 * Configuration Management
 * 
 * Loads and validates all configuration from environment variables.
 * NO secrets hard-coded - everything comes from env.
 */

import { ConfigError } from './utils/errors.js';

export interface StoreWooConfig {
  code: string;
  name: string;
  baseUrl: string;
  consumerKey: string;
  consumerSecret: string;
}

export interface StoreShopifyConfig {
  code: string;
  name: string;
  shop: string;
  accessToken: string;
}

export interface StoreAmazonConfig {
  code: string;
  name: string;
  region: string;
  marketplaceIds: string[];
  credentialsEnvPrefix: string; // e.g., 'AMAZON_STORE1' -> reads AMAZON_STORE1_ACCESS_KEY, etc.
}

export interface StoreWalmartConfig {
  code: string;
  name: string;
  clientId: string;
  clientSecret: string;
  environment: 'sandbox' | 'production';
}

export interface StoreStripeConfig {
  code: string;
  name: string;
  apiKey: string;
}

export interface Config {
  databaseUrl: string;
  wooStores: StoreWooConfig[];
  shopifyStores: StoreShopifyConfig[];
  amazonStores: StoreAmazonConfig[];
  walmartStores: StoreWalmartConfig[];
  stripeStores: StoreStripeConfig[];
  alertEmailFrom: string;
  alertEmailTo: string[];
  summaryEmailTo: string[];
  apiAuthToken: string;
  corsOrigin?: string;
  awsRegion?: string;
  shippoApiKey?: string;
  stripeApiKey?: string;
}

function parseJSONEnv(envVar: string, name: string): unknown {
  const value = process.env[envVar];
  if (!value) {
    return [];
  }
  
  try {
    return JSON.parse(value);
  } catch (error) {
    throw new ConfigError(
      `Invalid JSON in ${name} (${envVar}): ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

function parseStringArray(envVar: string, name: string): string[] {
  const value = process.env[envVar];
  if (!value) {
    return [];
  }
  
  // Support both comma-separated and JSON array formats
  if (value.startsWith('[')) {
    try {
      return JSON.parse(value);
    } catch {
      // Fall through to comma-separated
    }
  }
  
  return value.split(',').map(s => s.trim()).filter(s => s.length > 0);
}

function validateWooStore(store: unknown, index: number): StoreWooConfig {
  if (typeof store !== 'object' || store === null) {
    throw new ConfigError(`WooCommerce store ${index} must be an object`);
  }
  
  const s = store as Record<string, unknown>;
  
  const required = ['code', 'name', 'baseUrl', 'consumerKey', 'consumerSecret'];
  for (const field of required) {
    if (!s[field] || typeof s[field] !== 'string') {
      throw new ConfigError(`WooCommerce store ${index} missing or invalid field: ${field}`);
    }
  }
  
  return {
    code: s.code as string,
    name: s.name as string,
    baseUrl: (s.baseUrl as string).replace(/\/$/, ''), // Remove trailing slash
    consumerKey: s.consumerKey as string,
    consumerSecret: s.consumerSecret as string,
  };
}

function validateShopifyStore(store: unknown, index: number): StoreShopifyConfig {
  if (typeof store !== 'object' || store === null) {
    throw new ConfigError(`Shopify store ${index} must be an object`);
  }
  
  const s = store as Record<string, unknown>;
  
  const required = ['code', 'name', 'shop', 'accessToken'];
  for (const field of required) {
    if (!s[field] || typeof s[field] !== 'string') {
      throw new ConfigError(`Shopify store ${index} missing or invalid field: ${field}`);
    }
  }
  
  return {
    code: s.code as string,
    name: s.name as string,
    shop: (s.shop as string).replace(/\.myshopify\.com$/, '').replace(/^https?:\/\//, ''),
    accessToken: s.accessToken as string,
  };
}

function validateAmazonStore(store: unknown, index: number): StoreAmazonConfig {
  if (typeof store !== 'object' || store === null) {
    throw new ConfigError(`Amazon store ${index} must be an object`);
  }
  
  const s = store as Record<string, unknown>;
  
  const required = ['code', 'name', 'region', 'marketplaceIds', 'credentialsEnvPrefix'];
  for (const field of required) {
    if (!s[field]) {
      throw new ConfigError(`Amazon store ${index} missing field: ${field}`);
    }
  }
  
  if (!Array.isArray(s.marketplaceIds)) {
    throw new ConfigError(`Amazon store ${index} marketplaceIds must be an array`);
  }
  
  return {
    code: s.code as string,
    name: s.name as string,
    region: s.region as string,
    marketplaceIds: s.marketplaceIds as string[],
    credentialsEnvPrefix: s.credentialsEnvPrefix as string,
  };
}

function validateWalmartStore(store: unknown, index: number): StoreWalmartConfig {
  if (typeof store !== 'object' || store === null) {
    throw new ConfigError(`Walmart store ${index} must be an object`);
  }
  
  const s = store as Record<string, unknown>;
  
  const required = ['code', 'name', 'clientId', 'clientSecret', 'environment'];
  for (const field of required) {
    if (!s[field] || typeof s[field] !== 'string') {
      throw new ConfigError(`Walmart store ${index} missing or invalid field: ${field}`);
    }
  }
  
  if (s.environment !== 'sandbox' && s.environment !== 'production') {
    throw new ConfigError(`Walmart store ${index} environment must be 'sandbox' or 'production'`);
  }
  
  return {
    code: s.code as string,
    name: s.name as string,
    clientId: s.clientId as string,
    clientSecret: s.clientSecret as string,
    environment: s.environment as 'sandbox' | 'production',
  };
}

function validateStripeStore(store: unknown, index: number): StoreStripeConfig {
  if (typeof store !== 'object' || store === null) {
    throw new ConfigError(`Stripe store ${index} must be an object`);
  }
  
  const s = store as Record<string, unknown>;
  
  const required = ['code', 'name', 'apiKey'];
  for (const field of required) {
    if (!s[field] || typeof s[field] !== 'string') {
      throw new ConfigError(`Stripe store ${index} missing or invalid field: ${field}`);
    }
  }
  
  return {
    code: s.code as string,
    name: s.name as string,
    apiKey: s.apiKey as string,
  };
}

export function loadConfig(): Config {
  const isDev = process.env.NODE_ENV !== 'production';
  const databaseUrl = process.env.NEON_DATABASE_URL;
  if (!databaseUrl) {
    throw new ConfigError('NEON_DATABASE_URL environment variable is required');
  }
  
  let alertEmailFrom = process.env.ALERT_EMAIL_FROM;
  if (!alertEmailFrom) {
    if (isDev) {
      alertEmailFrom = 'dev@example.com';
    } else {
      throw new ConfigError('ALERT_EMAIL_FROM environment variable is required');
    }
  }
  
  let alertEmailTo = parseStringArray('ALERT_EMAIL_TO', 'Alert Email To');
  if (alertEmailTo.length === 0) {
    if (isDev) {
      alertEmailTo = ['dev@example.com'];
    } else {
      throw new ConfigError('ALERT_EMAIL_TO environment variable is required (comma-separated or JSON array)');
    }
  }
  
  let summaryEmailTo = parseStringArray('SUMMARY_EMAIL_TO', 'Summary Email To');
  if (summaryEmailTo.length === 0) {
    if (isDev) {
      summaryEmailTo = ['dev@example.com'];
    } else {
      throw new ConfigError('SUMMARY_EMAIL_TO environment variable is required (comma-separated or JSON array)');
    }
  }
  
  let apiAuthToken = process.env.API_AUTH_TOKEN;
  if (!apiAuthToken) {
    if (isDev) {
      apiAuthToken = 'dev-token';
    } else {
      throw new ConfigError('API_AUTH_TOKEN environment variable is required');
    }
  }
  
  const shippoApiKey = process.env.SHIPPO_API_KEY; // Optional
  const stripeApiKey = process.env.STRIPE_API_KEY; // Optional
  
  // Parse store configs
  const wooStoresRaw = parseJSONEnv('WOOCOMMERCE_STORES_JSON', 'WooCommerce Stores');
  const wooStores = Array.isArray(wooStoresRaw)
    ? wooStoresRaw.map((s, i) => validateWooStore(s, i))
    : [];
  
  const shopifyStoresRaw = parseJSONEnv('SHOPIFY_STORES_JSON', 'Shopify Stores');
  const shopifyStores = Array.isArray(shopifyStoresRaw)
    ? shopifyStoresRaw.map((s, i) => validateShopifyStore(s, i))
    : [];
  
  const amazonStoresRaw = parseJSONEnv('AMAZON_STORES_JSON', 'Amazon Stores');
  const amazonStores = Array.isArray(amazonStoresRaw)
    ? amazonStoresRaw.map((s, i) => validateAmazonStore(s, i))
    : [];
  
  const walmartStoresRaw = parseJSONEnv('WALMART_STORES_JSON', 'Walmart Stores');
  const walmartStores = Array.isArray(walmartStoresRaw)
    ? walmartStoresRaw.map((s, i) => validateWalmartStore(s, i))
    : [];
  
  // Parse Stripe stores (optional)
  const stripeStoresRaw = parseJSONEnv('STRIPE_STORES', 'Stripe Stores');
  const stripeStores = Array.isArray(stripeStoresRaw)
    ? stripeStoresRaw.map((s, i) => validateStripeStore(s, i))
    : [];
  
  return {
    databaseUrl,
    wooStores,
    shopifyStores,
    amazonStores,
    walmartStores,
    stripeStores,
    alertEmailFrom,
    alertEmailTo,
    summaryEmailTo,
    apiAuthToken,
    corsOrigin: process.env.CORS_ORIGIN,
    awsRegion: process.env.AWS_REGION || 'us-west-2',
    shippoApiKey,
    stripeApiKey,
  };
}

export interface ShippoConfig {
  apiKey: string;
}

export function getShippoConfig(config: Config): ShippoConfig | null {
  if (!config.shippoApiKey) {
    return null;
  }
  
  return {
    apiKey: config.shippoApiKey,
  };
}

export interface StripeConfig {
  apiKey: string;
}

export function getStripeConfig(config: Config): StripeConfig | null {
  if (!config.stripeApiKey) {
    return null;
  }
  
  return {
    apiKey: config.stripeApiKey,
  };
}

