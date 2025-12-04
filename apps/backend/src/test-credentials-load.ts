/**
 * Test script to verify credentials loading from database
 */

import { config } from 'dotenv';

// Load .env file for local development
if (process.env.NODE_ENV !== 'production') {
  try {
    config({ path: '.env' });
  } catch {
    // dotenv not available, skip
  }
}

import { initDatabase } from './db.js';
import { loadCredentialsFromDB } from './utils/loadCredentialsFromDB.js';
import { loadConfig } from './config.js';

async function test() {
  try {
    const config = loadConfig();
    initDatabase(config.databaseUrl);
    
    console.log('Loading credentials from database...');
    const credentials = await loadCredentialsFromDB();
    
    console.log('\n✅ Credentials loaded:');
    console.log('  WooCommerce stores:', credentials.wooStores.length);
    credentials.wooStores.forEach(s => console.log('    -', s.name, '(' + s.code + ')'));

    console.log('\n  Shopify stores:', credentials.shopifyStores.length);
    credentials.shopifyStores.forEach(s => console.log('    -', s.name, '(' + s.code + ')'));

    console.log('\n  Amazon stores:', credentials.amazonStores.length);
    credentials.amazonStores.forEach(s => console.log('    -', s.name, '(' + s.code + ')'));

    console.log('\n  Walmart stores:', credentials.walmartStores.length);
    credentials.walmartStores.forEach(s => console.log('    -', s.name, '(' + s.code + ')'));

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

test();

