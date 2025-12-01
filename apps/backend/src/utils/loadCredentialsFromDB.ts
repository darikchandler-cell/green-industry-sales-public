/**
 * Load Credentials from Database
 * 
 * Loads active credentials from the credentials table and converts them
 * to the store config format expected by the sync process.
 */

import { query } from '../db.js';
import { decryptCredentials } from './encryption.js';
import type { StoreWooConfig, StoreShopifyConfig, StoreAmazonConfig, StoreWalmartConfig } from '../config.js';
import { logger } from './logger.js';

export interface CredentialsFromDB {
  wooStores: StoreWooConfig[];
  shopifyStores: StoreShopifyConfig[];
  amazonStores: StoreAmazonConfig[];
  walmartStores: StoreWalmartConfig[];
}

export async function loadCredentialsFromDB(): Promise<CredentialsFromDB> {
  const log = logger.child({ operation: 'load_credentials_from_db' });
  
  // Query all active credentials
  const credentials = await query<{
    id: number;
    provider_type: string;
    name: string;
    code: string;
    encrypted_data: string;
    metadata: Record<string, unknown> | null;
    is_active: boolean;
  }>(
    `SELECT 
      id, provider_type, name, code, encrypted_data, metadata, is_active
    FROM credentials
    WHERE is_active = true
    ORDER BY provider_type, name`
  );

  log.info('Loading credentials from database', { count: credentials.length });

  const result: CredentialsFromDB = {
    wooStores: [],
    shopifyStores: [],
    amazonStores: [],
    walmartStores: [],
  };

  for (const cred of credentials) {
    try {
      // Decrypt credentials
      const decrypted = await decryptCredentials(cred.encrypted_data);

      switch (cred.provider_type) {
        case 'woocommerce': {
          const baseUrl = (cred.metadata?.baseUrl as string) || '';
          const consumerKey = (decrypted.consumerKey as string) || '';
          const consumerSecret = (decrypted.consumerSecret as string) || '';

          if (!baseUrl || !consumerKey || !consumerSecret) {
            log.warn('Skipping WooCommerce credential with missing fields', {
              code: cred.code,
              hasBaseUrl: !!baseUrl,
              hasConsumerKey: !!consumerKey,
              hasConsumerSecret: !!consumerSecret,
            });
            break;
          }

          result.wooStores.push({
            code: cred.code,
            name: cred.name,
            baseUrl,
            consumerKey,
            consumerSecret,
          });
          log.info('Loaded WooCommerce store', { code: cred.code, name: cred.name });
          break;
        }

        case 'shopify': {
          const shop = (cred.metadata?.shop as string) || '';
          const accessToken = (decrypted.accessToken as string) || '';

          if (!shop || !accessToken) {
            log.warn('Skipping Shopify credential with missing fields', {
              code: cred.code,
              hasShop: !!shop,
              hasAccessToken: !!accessToken,
            });
            break;
          }

          result.shopifyStores.push({
            code: cred.code,
            name: cred.name,
            shop,
            accessToken,
          });
          log.info('Loaded Shopify store', { code: cred.code, name: cred.name });
          break;
        }

        case 'amazon': {
          const clientId = (decrypted.clientId as string) || '';
          const clientSecret = (decrypted.clientSecret as string) || '';
          const refreshToken = (decrypted.refreshToken as string) || '';
          const sellerId = (cred.metadata?.sellerId as string) || '';

          if (!clientId || !clientSecret || !refreshToken) {
            log.warn('Skipping Amazon credential with missing fields', {
              code: cred.code,
              hasClientId: !!clientId,
              hasClientSecret: !!clientSecret,
              hasRefreshToken: !!refreshToken,
            });
            break;
          }

          // Amazon config uses credentialsEnvPrefix, but we'll need to handle this differently
          // For now, we'll create a config that can work with the existing fetchOrders function
          result.amazonStores.push({
            code: cred.code,
            name: cred.name,
            region: 'us-east-1', // Default, can be made configurable
            marketplaceIds: ['ATVPDKIKX0DER'], // Default US marketplace
            credentialsEnvPrefix: `AMAZON_${cred.code.toUpperCase()}`,
            // Store credentials in env-like structure for compatibility
            // We'll need to update fetchOrders to accept credentials directly
          } as StoreAmazonConfig & { clientId: string; clientSecret: string; refreshToken: string; sellerId?: string });
          
          // Store credentials temporarily in process.env for compatibility
          // TODO: Update fetchOrders to accept credentials directly
          process.env[`AMAZON_${cred.code.toUpperCase()}_CLIENT_ID`] = clientId;
          process.env[`AMAZON_${cred.code.toUpperCase()}_CLIENT_SECRET`] = clientSecret;
          process.env[`AMAZON_${cred.code.toUpperCase()}_REFRESH_TOKEN`] = refreshToken;
          if (sellerId) {
            process.env[`AMAZON_${cred.code.toUpperCase()}_SELLER_ID`] = sellerId;
          }

          log.info('Loaded Amazon store', { code: cred.code, name: cred.name });
          break;
        }

        case 'walmart': {
          const clientId = (decrypted.clientId as string) || '';
          const clientSecret = (decrypted.clientSecret as string) || '';
          const environment = ((cred.metadata?.environment as string) || 'production') as 'sandbox' | 'production';

          if (!clientId || !clientSecret) {
            log.warn('Skipping Walmart credential with missing fields', {
              code: cred.code,
              hasClientId: !!clientId,
              hasClientSecret: !!clientSecret,
            });
            break;
          }

          result.walmartStores.push({
            code: cred.code,
            name: cred.name,
            clientId,
            clientSecret,
            environment,
          });
          log.info('Loaded Walmart store', { code: cred.code, name: cred.name });
          break;
        }

        default:
          log.warn('Unknown provider type', { providerType: cred.provider_type, code: cred.code });
      }
    } catch (error) {
      log.error('Failed to load credential', {
        code: cred.code,
        providerType: cred.provider_type,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }

  log.info('Credentials loaded from database', {
    wooStores: result.wooStores.length,
    shopifyStores: result.shopifyStores.length,
    amazonStores: result.amazonStores.length,
    walmartStores: result.walmartStores.length,
  });

  return result;
}

