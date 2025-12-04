/**
 * Load Credentials from Database
 * 
 * Loads active credentials from the credentials table and converts them
 * to the store config format expected by the sync process.
 */

import { query } from '../db.js';
import { decryptCredentials } from './encryption.js';
import type { StoreWooConfig, StoreShopifyConfig, StoreAmazonConfig, StoreWalmartConfig, StoreStripeConfig } from '../config.js';
import { logger } from './logger.js';

export interface CredentialsFromDB {
  wooStores: StoreWooConfig[];
  shopifyStores: StoreShopifyConfig[];
  amazonStores: StoreAmazonConfig[];
  walmartStores: StoreWalmartConfig[];
  stripeStores: StoreStripeConfig[];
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
    stripeStores: [],
  };

  for (const cred of credentials) {
    try {
      // Decrypt credentials
      const decrypted = await decryptCredentials(cred.encrypted_data);

      switch (cred.provider_type) {
        case 'woocommerce': {
          let baseUrl = (cred.metadata?.baseUrl as string) || '';
          const consumerKey = (decrypted.consumerKey as string) || '';
          const consumerSecret = (decrypted.consumerSecret as string) || '';

          // Try to extract baseUrl from credentials if not in metadata
          if (!baseUrl && decrypted.baseUrl) {
            baseUrl = decrypted.baseUrl as string;
          }

          if (!baseUrl || !consumerKey || !consumerSecret) {
            log.warn('Skipping WooCommerce credential with missing fields', {
              code: cred.code,
              hasBaseUrl: !!baseUrl,
              hasConsumerKey: !!consumerKey,
              hasConsumerSecret: !!consumerSecret,
            });
            break;
          }

          // Ensure baseUrl has protocol
          if (!baseUrl.startsWith('http://') && !baseUrl.startsWith('https://')) {
            baseUrl = `https://${baseUrl}`;
          }

          // Remove trailing slash
          baseUrl = baseUrl.replace(/\/$/, '');

          result.wooStores.push({
            code: cred.code,
            name: cred.name,
            baseUrl,
            consumerKey,
            consumerSecret,
          });
          log.info('Loaded WooCommerce store', { code: cred.code, name: cred.name, baseUrl });
          break;
        }

        case 'shopify': {
          let shop = (cred.metadata?.shop as string) || '';
          const accessToken = (decrypted.accessToken as string) || '';

          // Try to extract shop from baseUrl if not in metadata
          if (!shop && cred.metadata?.baseUrl) {
            const baseUrl = cred.metadata.baseUrl as string;
            // Extract shop name from URL like https://shopname.myshopify.com
            const match = baseUrl.match(/([^.]+)\.myshopify\.com/);
            if (match) {
              shop = match[1] + '.myshopify.com';
            }
          }

          // Clean shop domain - remove protocol and path
          if (shop) {
            shop = shop.replace(/^https?:\/\//, '').split('/')[0];
            // Ensure it has .myshopify.com suffix if it's just the shop name
            if (!shop.includes('.')) {
              shop = `${shop}.myshopify.com`;
            }
          }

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
          log.info('Loaded Shopify store', { code: cred.code, name: cred.name, shop });
          break;
        }

        case 'amazon': {
          const clientId = (decrypted.clientId as string) || '';
          const clientSecret = (decrypted.clientSecret as string) || '';
          const refreshToken = (decrypted.refreshToken as string) || '';
          const awsAccessKeyId = (decrypted.awsAccessKeyId as string) || '';
          const awsSecretAccessKey = (decrypted.awsSecretAccessKey as string) || '';
          const iamRoleArn = (decrypted.iamRoleArn as string) || (cred.metadata?.iamRoleArn as string) || '';
          const sellerId = (cred.metadata?.sellerId as string) || '';

          if (!clientId || !clientSecret || !refreshToken) {
            log.warn('Skipping Amazon credential with missing LWA fields', {
              code: cred.code,
              hasClientId: !!clientId,
              hasClientSecret: !!clientSecret,
              hasRefreshToken: !!refreshToken,
            });
            break;
          }

          if (!awsAccessKeyId || !awsSecretAccessKey || !iamRoleArn) {
            log.warn('Amazon credential missing AWS credentials (will fail without Signature V4)', {
              code: cred.code,
              hasAwsAccessKey: !!awsAccessKeyId,
              hasAwsSecretKey: !!awsSecretAccessKey,
              hasRoleArn: !!iamRoleArn,
            });
          }

          // Amazon config uses credentialsEnvPrefix to read from environment
          // We need to set these in process.env before sync runs
          const envPrefix = `AMAZON_${cred.code.toUpperCase().replace(/-/g, '_')}`;
          
          result.amazonStores.push({
            code: cred.code,
            name: cred.name,
            region: (cred.metadata?.region as string) || 'na', // Default to North America geographic code
            marketplaceIds: (cred.metadata?.marketplaceIds as string[]) || ['ATVPDKIKX0DER'],
            credentialsEnvPrefix: envPrefix,
          });
          
          // Store credentials in process.env for fetchOrders to access
          process.env[`${envPrefix}_CLIENT_ID`] = clientId;
          process.env[`${envPrefix}_CLIENT_SECRET`] = clientSecret;
          process.env[`${envPrefix}_REFRESH_TOKEN`] = refreshToken;
          if (awsAccessKeyId) {
            process.env[`${envPrefix}_AWS_ACCESS_KEY_ID`] = awsAccessKeyId;
          }
          if (awsSecretAccessKey) {
            process.env[`${envPrefix}_AWS_SECRET_ACCESS_KEY`] = awsSecretAccessKey;
          }
          if (iamRoleArn) {
            process.env[`${envPrefix}_IAM_ROLE_ARN`] = iamRoleArn;
          }
          if (sellerId) {
            process.env[`${envPrefix}_SELLER_ID`] = sellerId;
          }

          log.info('Loaded Amazon store', { 
            code: cred.code, 
            name: cred.name,
            envPrefix,
            hasSellerId: !!sellerId,
            hasAwsCredentials: !!(awsAccessKeyId && awsSecretAccessKey && iamRoleArn),
          });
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

        case 'stripe': {
          const apiKey = (decrypted.apiKey as string) || '';

          if (!apiKey) {
            log.warn('Skipping Stripe credential with missing API key', {
              code: cred.code,
              hasApiKey: !!apiKey,
            });
            break;
          }

          result.stripeStores.push({
            code: cred.code,
            name: cred.name,
            apiKey,
          });
          log.info('Loaded Stripe store', { code: cred.code, name: cred.name });
          break;
        }

        default:
          log.warn('Unknown provider type', { providerType: cred.provider_type, code: cred.code });
      }
    } catch (error) {
      log.error('Failed to load credential', error instanceof Error ? error : undefined, {
        code: cred.code,
        providerType: cred.provider_type,
      });
    }
  }

  log.info('Credentials loaded from database', {
    wooStores: result.wooStores.length,
    shopifyStores: result.shopifyStores.length,
    amazonStores: result.amazonStores.length,
    walmartStores: result.walmartStores.length,
    stripeStores: result.stripeStores.length,
  });

  return result;
}

