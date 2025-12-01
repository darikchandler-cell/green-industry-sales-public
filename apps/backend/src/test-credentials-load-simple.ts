/**
 * Simple test to verify credentials can be loaded from database
 * This doesn't require all config env vars
 */

import { neon } from '@neondatabase/serverless';
import { decryptCredentials } from './utils/encryption.js';

const databaseUrl = process.env.NEON_DATABASE_URL;
if (!databaseUrl) {
  console.error('NEON_DATABASE_URL environment variable is required');
  process.exit(1);
}

const sql = neon(databaseUrl);

async function test() {
  try {
    console.log('Loading credentials from database...\n');
    
    const credentials = await sql(`
      SELECT 
        id, provider_type, name, code, encrypted_data, metadata, is_active
      FROM credentials
      WHERE is_active = true
      ORDER BY provider_type, code
    `);

    console.log(`Found ${credentials.length} active credentials\n`);

    const result = {
      wooStores: 0,
      shopifyStores: 0,
      amazonStores: 0,
      walmartStores: 0,
      errors: [] as string[],
    };

    for (const cred of credentials) {
      try {
        const decrypted = await decryptCredentials(cred.encrypted_data);
        
        switch (cred.provider_type) {
          case 'woocommerce': {
            const baseUrl = (cred.metadata?.baseUrl as string) || decrypted.baseUrl || '';
            const consumerKey = (decrypted.consumerKey as string) || '';
            const consumerSecret = (decrypted.consumerSecret as string) || '';
            
            if (baseUrl && consumerKey && consumerSecret) {
              result.wooStores++;
              console.log(`✅ WooCommerce: ${cred.name} (${cred.code})`);
            } else {
              result.errors.push(`WooCommerce ${cred.code}: Missing fields`);
              console.log(`⚠️  WooCommerce: ${cred.name} (${cred.code}) - Missing fields`);
            }
            break;
          }
          
          case 'shopify': {
            const shop = (cred.metadata?.shop as string) || '';
            const accessToken = (decrypted.accessToken as string) || '';
            
            if (shop && accessToken) {
              result.shopifyStores++;
              console.log(`✅ Shopify: ${cred.name} (${cred.code})`);
            } else {
              result.errors.push(`Shopify ${cred.code}: Missing fields`);
              console.log(`⚠️  Shopify: ${cred.name} (${cred.code}) - Missing fields`);
            }
            break;
          }
          
          case 'amazon': {
            const clientId = (decrypted.clientId as string) || '';
            const clientSecret = (decrypted.clientSecret as string) || '';
            const refreshToken = (decrypted.refreshToken as string) || '';
            
            if (clientId && clientSecret && refreshToken) {
              result.amazonStores++;
              console.log(`✅ Amazon: ${cred.name} (${cred.code})`);
            } else {
              result.errors.push(`Amazon ${cred.code}: Missing fields`);
              console.log(`⚠️  Shopify: ${cred.name} (${cred.code}) - Missing fields`);
            }
            break;
          }
          
          case 'walmart': {
            const clientId = (decrypted.clientId as string) || '';
            const clientSecret = (decrypted.clientSecret as string) || '';
            
            if (clientId && clientSecret) {
              result.walmartStores++;
              console.log(`✅ Walmart: ${cred.name} (${cred.code})`);
            } else {
              result.errors.push(`Walmart ${cred.code}: Missing fields`);
              console.log(`⚠️  Walmart: ${cred.name} (${cred.code}) - Missing fields`);
            }
            break;
          }
        }
      } catch (error) {
        result.errors.push(`${cred.code}: ${error instanceof Error ? error.message : 'Unknown error'}`);
        console.log(`❌ ${cred.provider_type}: ${cred.name} (${cred.code}) - ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    }

    console.log('\n=== Summary ===');
    console.log(`WooCommerce stores: ${result.wooStores}`);
    console.log(`Shopify stores: ${result.shopifyStores}`);
    console.log(`Amazon stores: ${result.amazonStores}`);
    console.log(`Walmart stores: ${result.walmartStores}`);
    console.log(`Total ready for sync: ${result.wooStores + result.shopifyStores + result.amazonStores + result.walmartStores}`);
    
    if (result.errors.length > 0) {
      console.log(`\n⚠️  ${result.errors.length} credentials have issues:`);
      result.errors.forEach(err => console.log(`  - ${err}`));
    } else {
      console.log('\n✅ All credentials are ready for sync!');
    }
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

test();

