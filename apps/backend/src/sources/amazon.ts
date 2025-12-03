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
import { SignatureV4 } from '@aws-sdk/signature-v4';
import { HttpRequest } from '@aws-sdk/protocol-http';
import { logger } from '../utils/logger.js';
import type { StoreAmazonConfig } from '../config.js';
import type { Order, OrderItem } from '../models.js';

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
 * Sign SP-API request with AWS Signature V4
 */
async function signRequest(
  url: string,
  method: string,
  accessToken: string,
  awsAccessKeyId?: string,
  awsSecretAccessKey?: string,
  iamRoleArn?: string
): Promise<RequestInit> {
  // If AWS credentials are not provided, use basic auth (may fail but allows testing)
  if (!awsAccessKeyId || !awsSecretAccessKey) {
    return {
      method,
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'x-amz-access-token': accessToken,
        'Content-Type': 'application/json',
      },
    };
  }

  // Parse URL to get host and path
  const urlObj = new URL(url);
  const host = urlObj.hostname;
  const path = urlObj.pathname + urlObj.search;
  
  // Determine AWS region from endpoint
  // sellingpartnerapi-na.amazon.com -> us-east-1
  // sellingpartnerapi-eu.amazon.com -> eu-west-1
  // sellingpartnerapi-fe.amazon.com -> us-west-2 (or ap-southeast-1)
  let awsRegion = 'us-east-1';
  if (host.includes('-eu.')) {
    awsRegion = 'eu-west-1';
  } else if (host.includes('-fe.')) {
    awsRegion = 'us-west-2';
  }

  // Create HTTP request
  const request = new HttpRequest({
    method,
    protocol: urlObj.protocol,
    hostname: host,
    path,
    headers: {
      'host': host,
      'x-amz-access-token': accessToken,
      'Content-Type': 'application/json',
    },
  });

  // Sign the request
  const signer = new SignatureV4({
    credentials: {
      accessKeyId: awsAccessKeyId,
      secretAccessKey: awsSecretAccessKey,
    },
    region: awsRegion,
    service: 'execute-api',
  });

  const signedRequest = await signer.sign(request);

  // Convert to fetch-compatible format
  return {
    method: signedRequest.method,
    headers: signedRequest.headers as Record<string, string>,
  };
}

/**
 * Fetch orders from Amazon SP-API
 */
async function fetchAmazonOrdersPage(
  store: StoreAmazonConfig,
  accessToken: string,
  awsAccessKeyId?: string,
  awsSecretAccessKey?: string,
  iamRoleArn?: string,
  createdAfter?: Date,
  createdBefore?: Date,
  nextToken?: string
): Promise<{ orders: AmazonOrder[]; nextToken?: string }> {
  // Amazon SP-API uses geographic region endpoints
  // Format: https://sellingpartnerapi-{geo}.amazon.com
  // Valid geographic codes: na (North America), eu (Europe), fe (Far East)
  // The region config can be either AWS region (e.g., us-east-1) or geographic code (e.g., na)
  const region = store.region || 'na';
  const baseUrl = getSPApiEndpoint(region);
  const url = new URL(`${baseUrl}/orders/v0/orders`);
  
  if (nextToken) {
    url.searchParams.set('NextToken', nextToken);
  } else {
    url.searchParams.set('MarketplaceIds', store.marketplaceIds.join(','));
    if (createdAfter) {
      url.searchParams.set('CreatedAfter', createdAfter.toISOString());
    }
    if (createdBefore) {
      url.searchParams.set('CreatedBefore', createdBefore.toISOString());
    }
    url.searchParams.set('MaxResultsPerPage', '100');
  }
  
  // Sign the request
  const requestInit = await signRequest(
    url.toString(),
    'GET',
    accessToken,
    awsAccessKeyId,
    awsSecretAccessKey,
    iamRoleArn
  );
  
  const response = await fetch(url.toString(), requestInit);
  
  if (!response.ok) {
    const errorText = await response.text();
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
  awsSecretAccessKey?: string,
  iamRoleArn?: string
): Promise<AmazonOrder['OrderItems']> {
  // Use the same region as the orders endpoint
  const region = store.region || 'na';
  const baseUrl = getSPApiEndpoint(region);
  const url = new URL(
    `${baseUrl}/orders/v0/orders/${orderId}/orderItems`
  );
  
  // Sign the request
  const requestInit = await signRequest(
    url.toString(),
    'GET',
    accessToken,
    awsAccessKeyId,
    awsSecretAccessKey,
    iamRoleArn
  );
  
  const response = await fetch(url.toString(), requestInit);
  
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

function normalizeStatus(status: string): string {
  const normalized = status.toLowerCase();
  const statusMap: Record<string, string> = {
    'pending': 'pending',
    'unshipped': 'processing',
    'partiallyshipped': 'processing',
    'shipped': 'completed',
    'canceled': 'cancelled',
    'unfulfillable': 'cancelled',
  };
  
  return statusMap[normalized] || normalized;
}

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
  const iamRoleArn = process.env[`${store.credentialsEnvPrefix}_IAM_ROLE_ARN`];
  
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      `Missing Amazon credentials. Need ${store.credentialsEnvPrefix}_CLIENT_ID, ` +
      `${store.credentialsEnvPrefix}_CLIENT_SECRET, and ${store.credentialsEnvPrefix}_REFRESH_TOKEN`
    );
  }
  
  if (!awsAccessKeyId || !awsSecretAccessKey) {
    log.warn('AWS credentials not found - requests may fail without Signature V4 signing', {
      hasAwsAccessKey: !!awsAccessKeyId,
      hasAwsSecretKey: !!awsSecretAccessKey,
    });
  }
  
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
        awsAccessKeyId, 
        awsSecretAccessKey, 
        iamRoleArn,
        since, 
        until, 
        nextToken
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
              awsSecretAccessKey,
              iamRoleArn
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
    
    const order: Order = {
      id: 0,
      storeId: 0,
      customerId: null, // Will be set during sync
      externalOrderId: amazonOrder.AmazonOrderId,
      orderNumber: amazonOrder.AmazonOrderId,
      status: normalizeStatus(amazonOrder.OrderStatus),
      placedAt,
      updatedAt,
      currency: amazonOrder.OrderTotal?.CurrencyCode || null,
      totalGross: parseFloat(amazonOrder.OrderTotal?.Amount || '0') || null,
      totalTax: null, // Amazon doesn't provide this at order level
      totalShipping: null, // Amazon doesn't provide this at order level
      totalDiscount: null,
      shippingCostActual: null, // Will be set by Shippo sync
      shippingProfit: null, // Will be set by Shippo sync
      customerEmail: amazonOrder.BuyerInfo?.BuyerEmail || null,
      customerName: amazonOrder.BuyerInfo?.BuyerName || null,
      shippingCountry: amazonOrder.ShippingAddress?.CountryCode || null,
      shippingState: amazonOrder.ShippingAddress?.StateOrRegion || null,
      shippingCity: amazonOrder.ShippingAddress?.City || null,
      shippingPostcode: amazonOrder.ShippingAddress?.PostalCode || null,
      createdAt: new Date(),
      updatedRowAt: new Date(),
    };
    
    const items: OrderItem[] = (amazonOrder.OrderItems || []).map(amazonItem => ({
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

