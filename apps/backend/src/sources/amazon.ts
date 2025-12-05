/**
 * Amazon SP-API Integration
 * 
 * Fetches orders from Amazon via Selling Partner API (SP-API).
 * Extracts all essential sales data: order ID, date, customer, location, items with titles/quantities.
 * 
 * Note: SP-API requires LWA (Login with Amazon) authentication and proper IAM roles.
 * Credentials should be provided via environment variables with the prefix specified in config.
 */

import fetch from 'node-fetch';
import { logger } from '../utils/logger.js';
import type { StoreAmazonConfig } from '../config.js';
import type { Order, OrderItem } from '../models.js';
import { normalizeAmazonStatus } from '../utils/statusNormalization.js';

export interface AmazonOrder {
  AmazonOrderId: string;
  PurchaseDate: string;
  LastUpdateDate: string;
  OrderStatus: string;
  OrderTotal?: {
    Amount: string;
    CurrencyCode: string;
  };
  NumberOfItemsShipped?: number;
  NumberOfItemsUnshipped?: number;
  ShippingAddress?: {
    CountryCode: string;
    StateOrRegion: string;
    City: string;
    PostalCode: string;
  };
  BuyerInfo?: {
    BuyerEmail: string;
    BuyerName: string;
    BuyerPhone?: string;
  };
  OrderItems?: Array<{
    OrderItemId: string;
    ASIN: string;
    SellerSKU: string;
    Title: string;
    QuantityOrdered: number;
    ItemPrice?: {
      Amount: string;
      CurrencyCode: string;
    };
    ShippingPrice?: {
      Amount: string;
    };
    ItemTax?: {
      Amount: string;
    };
  }>;
}

interface LWATokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

/**
 * Get LWA access token for SP-API authentication
 */
async function getLWAToken(
  clientId: string,
  clientSecret: string,
  refreshToken: string
): Promise<string> {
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
  
  // Log token info for debugging (first 20 chars only for security)
  console.log('✅ LWA token obtained:', {
    tokenType: data.token_type,
    expiresIn: data.expires_in,
    tokenPreview: data.access_token.substring(0, 20) + '...',
  });
  
  return data.access_token;
}

/**
 * Map AWS region or geographic code to SP-API endpoint
 * SP-API uses geographic codes: na (North America), eu (Europe), fe (Far East)
 */
function getSPApiEndpoint(region: string): string {
  // If already a geographic code, use it directly
  if (['na', 'eu', 'fe'].includes(region.toLowerCase())) {
    return `https://sellingpartnerapi-${region.toLowerCase()}.amazon.com`;
  }
  
  // Map AWS regions to SP-API geographic codes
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
  
  const geoCode = regionMap[region.toLowerCase()] || 'na'; // Default to North America
  return `https://sellingpartnerapi-${geoCode}.amazon.com`;
}

/**
 * Create SP-API request headers with optional AWS Signature V4 signing
 * 
 * If AWS credentials are provided, uses AWS Signature V4 signing (preferred).
 * Otherwise, falls back to LWA token only.
 */
async function createRequestHeaders(
  accessToken: string,
  url: URL,
  method: string = 'GET',
  awsAccessKeyId?: string,
  awsSecretAccessKey?: string,
  awsRegion?: string
): Promise<Record<string, string>> {
  const baseHeaders: Record<string, string> = {
    'x-amz-access-token': accessToken,
    'Content-Type': 'application/json',
  };
  
  // If IAM credentials are available, use AWS Signature V4 signing
  if (awsAccessKeyId && awsSecretAccessKey && awsRegion) {
    try {
      // Use aws4 package (same as working app)
      const { createRequire } = await import('module');
      const require = createRequire(import.meta.url);
      const aws4 = require('aws4');
      
      // Prepare request for AWS Signature V4 signing (matching working app format exactly)
      // Note: aws4 expects 'host' (not hostname) and 'path' (includes query string)
      // Don't set Host header - aws4 will set it automatically
      // Ensure path starts with / and includes query string
      const path = url.pathname + url.search;
      
      // Headers must be lowercase for AWS Signature V4 canonical headers
      // x-amz-access-token is case-sensitive and must be lowercase
      const request = {
        host: url.hostname,
        method: method,
        path: path.startsWith('/') ? path : '/' + path,
        headers: {
          'x-amz-access-token': accessToken,  // Must be lowercase
          'content-type': 'application/json',  // Lowercase for signing
        },
      };
      
      // Log request before signing
      console.log('📝 Request before signing:', {
        host: request.host,
        method: request.method,
        path: request.path,
        headers: Object.keys(request.headers),
      });
      
      // Sign the request with AWS Signature V4
      // aws4.sign modifies the request object in place and returns it
      const signedRequest = aws4.sign(request, {
        accessKeyId: awsAccessKeyId,
        secretAccessKey: awsSecretAccessKey,
        region: awsRegion,
        service: 'execute-api',
      });
      
      // Log signed headers for debugging (excluding sensitive values)
      const headerKeys = Object.keys(signedRequest.headers || {});
      console.log('✅ AWS Signature V4 signing successful');
      console.log(`   Region: ${awsRegion}`);
      console.log(`   Service: execute-api`);
      console.log(`   Signed headers: ${headerKeys.join(', ')}`);
      if (signedRequest.headers?.['Authorization']) {
        console.log(`   Authorization: ${signedRequest.headers['Authorization'].substring(0, 50)}...`);
      }
      if (signedRequest.headers?.['X-Amz-Date']) {
        console.log(`   X-Amz-Date: ${signedRequest.headers['X-Amz-Date']}`);
      }
      if (signedRequest.headers?.['Host']) {
        console.log(`   Host: ${signedRequest.headers['Host']}`);
      }
      
      // Return signed headers exactly as aws4 provides them
      // aws4 modifies the request object in place, so signedRequest.headers is the same as request.headers
      // Create a clean copy to avoid any reference issues
      const finalHeaders: Record<string, string> = {};
      for (const [key, value] of Object.entries(signedRequest.headers || {})) {
        finalHeaders[key] = value as string;
      }
      return finalHeaders;
    } catch (error) {
      // If signing fails, fall back to LWA token only
      console.warn('⚠️  AWS Signature V4 signing failed, falling back to LWA token only:', error);
      return baseHeaders;
    }
  }
  
  // Fallback: LWA token only (may work for some endpoints)
  return baseHeaders;
}

/**
 * Fetch orders from Amazon SP-API
 */
async function fetchAmazonOrdersPage(
  store: StoreAmazonConfig,
  accessToken: string,
  createdAfter?: Date,
  createdBefore?: Date,
  nextToken?: string,
  awsAccessKeyId?: string,
  awsSecretAccessKey?: string
): Promise<{ orders: AmazonOrder[]; nextToken?: string }> {
  const log = logger.child({ store: store.code, platform: 'amazon', operation: 'fetchOrdersPage' });
  
  // Amazon SP-API uses geographic region endpoints
  // Format: https://sellingpartnerapi-{geo}.amazon.com
  // Valid geographic codes: na (North America), eu (Europe), fe (Far East)
  // The region config can be either AWS region (e.g., us-east-1) or geographic code (e.g., na)
  const region = store.region || 'na';
  const baseUrl = getSPApiEndpoint(region);
  const url = new URL(`${baseUrl}/orders/v0/orders`);
  
  // Always set MarketplaceIds (required parameter)
  url.searchParams.set('MarketplaceIds', store.marketplaceIds.join(','));
  
  if (nextToken) {
    // When using NextToken, only NextToken is needed (per Amazon spec)
    url.searchParams.set('NextToken', nextToken);
  } else {
    // Initial request - set date filters and page size
    // Note: CreatedAfter is optional but recommended for incremental syncs
    if (createdAfter) {
      url.searchParams.set('CreatedAfter', createdAfter.toISOString());
    }
    if (createdBefore) {
      url.searchParams.set('CreatedBefore', createdBefore.toISOString());
    }
    url.searchParams.set('MaxResultsPerPage', '100');
  }
  
  // Log URL for debugging
  console.log(`🔗 Final URL: ${url.toString()}`);
  
  // Map geographic code to AWS region for signing
  // For signing, we need AWS region (e.g., us-west-2), not geographic code (e.g., na)
  // Use the store's configured region if it's an AWS region (e.g., us-west-2)
  // Otherwise map geographic code to a default AWS region
  const awsRegion = region.includes('-') ? region : 
    (region === 'na' ? 'us-west-2' :  // Use us-west-2 for na (matching working app)
     region === 'eu' ? 'eu-west-1' : 
     region === 'fe' ? 'ap-southeast-1' : 'us-west-2');
  
  // Create request headers with AWS Signature V4 if credentials available
  const useSignatureV4 = !!(awsAccessKeyId && awsSecretAccessKey);
  const headers = await createRequestHeaders(
    accessToken,
    url,
    'GET',
    awsAccessKeyId,
    awsSecretAccessKey,
    awsRegion
  );
  
  log.debug('Making Amazon SP-API request', {
    url: url.toString(),
    method: 'GET',
    hasNextToken: !!nextToken,
    useSignatureV4,
    hasAwsCredentials: useSignatureV4,
  });
  
  const response = await fetch(url.toString(), {
    method: 'GET',
    headers,
  });
  
  if (!response.ok) {
    const errorText = await response.text();
    const errorHeaders = Object.fromEntries(response.headers.entries());
    
    // Log detailed error information for debugging
    log.error('Amazon SP-API request failed', new Error(errorText), {
      status: response.status,
      statusText: response.statusText,
      url: url.toString(),
      headers: errorHeaders,
      errorBody: errorText,
    });
    
    throw new Error(`Amazon SP-API error (${response.status}): ${errorText}`);
  }
  
  const data = await response.json() as {
    payload: {
      Orders: AmazonOrder[];
      NextToken?: string;
    };
  };
  
  return {
    orders: data.payload.Orders || [],
    nextToken: data.payload.NextToken,
  };
}

/**
 * Fetch order items for a specific order
 */
async function fetchAmazonOrderItems(
  store: StoreAmazonConfig,
  accessToken: string,
  orderId: string,
  awsAccessKeyId?: string,
  awsSecretAccessKey?: string
): Promise<AmazonOrder['OrderItems']> {
  // Use the same region as the orders endpoint
  const region = store.region || 'na';
  const baseUrl = getSPApiEndpoint(region);
  const url = new URL(
    `${baseUrl}/orders/v0/orders/${orderId}/orderItems`
  );
  
  // Map geographic code to AWS region for signing
  // Use the store's configured region if it's an AWS region (e.g., us-west-2)
  const awsRegion = region.includes('-') ? region : 
    (region === 'na' ? 'us-west-2' :  // Use us-west-2 for na (matching working app)
     region === 'eu' ? 'eu-west-1' : 
     region === 'fe' ? 'ap-southeast-1' : 'us-west-2');
  
  // Create request headers with AWS Signature V4 if credentials available
  const headers = await createRequestHeaders(
    accessToken,
    url,
    'GET',
    awsAccessKeyId,
    awsSecretAccessKey,
    awsRegion
  );
  
  const response = await fetch(url.toString(), {
    method: 'GET',
    headers,
  });
  
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Amazon SP-API order items error (${response.status}): ${errorText}`);
  }
  
  const data = await response.json() as {
    payload: {
      OrderItems: AmazonOrder['OrderItems'];
    };
  };
  
  return data.payload.OrderItems || [];
}

// Status normalization is now handled by normalizeAmazonStatus utility

export async function fetchOrders(
  store: StoreAmazonConfig,
  since?: Date,
  until?: Date
): Promise<Array<{ order: Order; items: OrderItem[] }>> {
  const log = logger.child({ store: store.code, platform: 'amazon' });
  log.info('Fetching Amazon orders', { 
    since: since?.toISOString(),
    until: until?.toISOString(),
  });
  
  // Get credentials from environment using prefix
  const clientId = process.env[`${store.credentialsEnvPrefix}_CLIENT_ID`];
  const clientSecret = process.env[`${store.credentialsEnvPrefix}_CLIENT_SECRET`];
  const refreshToken = process.env[`${store.credentialsEnvPrefix}_REFRESH_TOKEN`];
  const awsAccessKeyId = process.env[`${store.credentialsEnvPrefix}_AWS_ACCESS_KEY_ID`];
  const awsSecretAccessKey = process.env[`${store.credentialsEnvPrefix}_AWS_SECRET_ACCESS_KEY`];
  
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      `Missing Amazon credentials. Need ${store.credentialsEnvPrefix}_CLIENT_ID, ` +
      `${store.credentialsEnvPrefix}_CLIENT_SECRET, and ${store.credentialsEnvPrefix}_REFRESH_TOKEN`
    );
  }
  
  // Log credential availability
  const hasAwsCredentials = !!(awsAccessKeyId && awsSecretAccessKey);
  log.info('Amazon credentials loaded', {
    hasLwaCredentials: true,
    hasAwsCredentials,
    willUseSignatureV4: hasAwsCredentials,
  });
  
  // Get access token
  const accessToken = await getLWAToken(clientId, clientSecret, refreshToken);
  
  const allOrders: AmazonOrder[] = [];
  let nextToken: string | undefined = undefined;
  let hasMore = true;
  
  while (hasMore) {
    try {
      const result = await fetchAmazonOrdersPage(
        store, 
        accessToken, 
        since, 
        until, 
        nextToken,
        awsAccessKeyId,
        awsSecretAccessKey
      );
      
      if (result.orders.length === 0) {
        hasMore = false;
      } else {
        // Fetch order items for each order
        for (const order of result.orders) {
          try {
            const items = await fetchAmazonOrderItems(
              store, 
              accessToken, 
              order.AmazonOrderId,
              awsAccessKeyId,
              awsSecretAccessKey
            );
            order.OrderItems = items;
          } catch (error) {
            log.warn('Failed to fetch order items', { orderId: order.AmazonOrderId, error });
            // Continue without items
          }
        }
        
        allOrders.push(...result.orders);
        nextToken = result.nextToken;
        hasMore = !!nextToken;
      }
    } catch (error) {
      log.error('Failed to fetch Amazon orders page', error as Error, { nextToken });
      throw error;
    }
  }
  
  log.info(`Fetched ${allOrders.length} Amazon orders`);
  
  // Transform to our data model
  return allOrders.map(amazonOrder => {
    const placedAt = new Date(amazonOrder.PurchaseDate);
    const updatedAt = new Date(amazonOrder.LastUpdateDate);
    
    // Calculate order-level totals from line items
    const orderItems = amazonOrder.OrderItems || [];
    let totalTax = 0;
    let totalShipping = 0;
    
    for (const item of orderItems) {
      // Sum tax from all items (tax is per item, not per quantity)
      if (item.ItemTax?.Amount) {
        totalTax += parseFloat(item.ItemTax.Amount) * (item.QuantityOrdered || 1);
      }
      // Sum shipping from all items (shipping is per item, not per quantity)
      if (item.ShippingPrice?.Amount) {
        totalShipping += parseFloat(item.ShippingPrice.Amount) * (item.QuantityOrdered || 1);
      }
    }
    
    const order: Order = {
      id: 0,
      storeId: 0,
      customerId: null, // Will be set during sync
      externalOrderId: amazonOrder.AmazonOrderId,
      orderNumber: amazonOrder.AmazonOrderId,
      status: normalizeAmazonStatus(amazonOrder.OrderStatus),
      placedAt,
      updatedAt,
      currency: amazonOrder.OrderTotal?.CurrencyCode || null,
      totalGross: parseFloat(amazonOrder.OrderTotal?.Amount || '0') || null,
      totalTax: totalTax > 0 ? totalTax : null,
      totalShipping: totalShipping > 0 ? totalShipping : null,
      totalDiscount: null, // Amazon doesn't provide discount at order or item level
      shippingCostActual: null, // Will be set by Shippo sync
      shippingProfit: null, // Will be set by Shippo sync
      platformFee: null, // Will be calculated during margin backfill
      paymentProcessingFee: null, // Not applicable for Amazon
      totalCogs: null, // Will be calculated during margin backfill
      netMargin: null, // Will be calculated during margin backfill
      customerEmail: amazonOrder.BuyerInfo?.BuyerEmail || null,
      customerName: amazonOrder.BuyerInfo?.BuyerName || null,
      customerPhone: amazonOrder.BuyerInfo?.BuyerPhone || null,
      shippingCountry: amazonOrder.ShippingAddress?.CountryCode || null,
      shippingState: amazonOrder.ShippingAddress?.StateOrRegion || null,
      shippingCity: amazonOrder.ShippingAddress?.City || null,
      shippingPostcode: amazonOrder.ShippingAddress?.PostalCode || null,
      createdAt: new Date(),
      updatedRowAt: new Date(),
    };
    
    const items: OrderItem[] = orderItems.map(amazonItem => ({
      id: 0,
      orderId: 0,
      rawSku: amazonItem.SellerSKU || '',
      normalizedSku: '',
      title: amazonItem.Title || null,
      quantity: amazonItem.QuantityOrdered || 0,
      pricePerUnit: parseFloat(amazonItem.ItemPrice?.Amount || '0') || 0,
      lineSubtotal: parseFloat(amazonItem.ItemPrice?.Amount || '0') * (amazonItem.QuantityOrdered || 0) || null,
      lineTotal: (parseFloat(amazonItem.ItemPrice?.Amount || '0') + 
                  parseFloat(amazonItem.ShippingPrice?.Amount || '0') +
                  parseFloat(amazonItem.ItemTax?.Amount || '0')) * (amazonItem.QuantityOrdered || 0) || null,
      cogsPerUnit: null, // Will be calculated during sync
      lineCogs: null, // Will be calculated during sync
      lineProfit: null, // Will be calculated during sync
      createdAt: new Date(),
    }));
    
    return { order, items };
  });
}

