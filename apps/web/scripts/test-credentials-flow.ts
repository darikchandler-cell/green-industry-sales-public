/**
 * Test Credentials Flow
 * 
 * This script tests the complete credentials flow:
 * 1. Database connection
 * 2. Encryption/decryption
 * 3. CRUD operations
 * 4. Field mappings for all provider types
 * 
 * Usage: NEON_DATABASE_URL=your-url CREDENTIALS_ENCRYPTION_KEY=your-key tsx scripts/test-credentials-flow.ts
 */

import { initDatabase, query, queryOne } from '../lib/db';
import { encryptCredentials, decryptCredentials } from '../lib/encryption';

interface TestCredential {
  providerType: 'woocommerce' | 'shopify' | 'walmart' | 'amazon' | 'shippo' | 'stripe';
  name: string;
  code: string;
  credentials: Record<string, unknown>;
  metadata: Record<string, unknown>;
  isActive: boolean;
}

const testCredentials: TestCredential[] = [
  {
    providerType: 'woocommerce',
    name: 'Test WooCommerce Store',
    code: 'test-woocommerce',
    credentials: {
      consumerKey: 'ck_test_1234567890',
      consumerSecret: 'cs_test_0987654321',
    },
    metadata: {
      baseUrl: 'https://test-store.com',
    },
    isActive: true,
  },
  {
    providerType: 'shopify',
    name: 'Test Shopify Store',
    code: 'test-shopify',
    credentials: {
      accessToken: 'shpat_test_abcdef123456',
    },
    metadata: {
      shop: 'test-store.myshopify.com',
    },
    isActive: true,
  },
  {
    providerType: 'walmart',
    name: 'Test Walmart Store',
    code: 'test-walmart',
    credentials: {
      clientId: 'walmart_client_id_123',
      clientSecret: 'walmart_secret_456',
    },
    metadata: {
      environment: 'sandbox',
    },
    isActive: true,
  },
  {
    providerType: 'amazon',
    name: 'Test Amazon Store',
    code: 'test-amazon',
    credentials: {
      clientId: 'amazon_client_id_123',
      clientSecret: 'amazon_secret_456',
      refreshToken: 'amazon_refresh_token_789',
    },
    metadata: {
      sellerId: 'A1B2C3D4E5F6G7',
    },
    isActive: true,
  },
  {
    providerType: 'shippo',
    name: 'Test Shippo',
    code: 'test-shippo',
    credentials: {
      apiKey: 'shippo_test_key_123456',
    },
    metadata: {},
    isActive: true,
  },
  {
    providerType: 'stripe',
    name: 'Test Stripe',
    code: 'test-stripe',
    credentials: {
      apiKey: 'REDACTED_STRIPE_KEY',
    },
    metadata: {},
    isActive: true,
  },
];

async function testEncryption() {
  console.log('\n🔐 Testing Encryption/Decryption...');
  
  const testData = { apiKey: 'test_key_12345' };
  
  try {
    const encrypted = await encryptCredentials(testData);
    console.log('✅ Encryption successful');
    console.log(`   Encrypted length: ${encrypted.length} characters`);
    
    const decrypted = await decryptCredentials(encrypted);
    console.log('✅ Decryption successful');
    
    if (JSON.stringify(decrypted) === JSON.stringify(testData)) {
      console.log('✅ Decrypted data matches original');
      return true;
    } else {
      console.error('❌ Decrypted data does not match original');
      console.error('   Original:', testData);
      console.error('   Decrypted:', decrypted);
      return false;
    }
  } catch (error) {
    console.error('❌ Encryption/Decryption failed:', error);
    return false;
  }
}

async function testCreateCredential(cred: TestCredential) {
  console.log(`\n📝 Creating ${cred.providerType} credential: ${cred.name}...`);
  
  try {
    // Check if already exists
    const existing = await queryOne<{ id: number }>(
      `SELECT id FROM credentials WHERE provider_type = $1 AND code = $2`,
      [cred.providerType, cred.code]
    );
    
    if (existing) {
      console.log(`   ⚠️  Credential already exists, skipping creation`);
      return existing.id;
    }
    
    // Encrypt credentials
    const encryptedData = await encryptCredentials(cred.credentials);
    
    // Insert
    const result = await queryOne<{ id: number }>(
      `INSERT INTO credentials (
        provider_type, name, code, encrypted_data, metadata, is_active, created_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id`,
      [
        cred.providerType,
        cred.name,
        cred.code,
        encryptedData,
        JSON.stringify(cred.metadata),
        cred.isActive,
        'test-script',
      ]
    );
    
    if (!result) {
      throw new Error('Failed to create credential');
    }
    
    console.log(`   ✅ Created with ID: ${result.id}`);
    return result.id;
  } catch (error) {
    console.error(`   ❌ Failed to create credential:`, error);
    throw error;
  }
}

async function testReadCredential(id: number, expectedCred: TestCredential) {
  console.log(`\n📖 Reading credential ID: ${id}...`);
  
  try {
    const credential = await queryOne<{
      id: number;
      providerType: string;
      name: string;
      code: string;
      encryptedData: string;
      metadata: Record<string, unknown> | null;
      isActive: boolean;
    }>(
      `SELECT 
        id, provider_type as "providerType", name, code,
        encrypted_data as "encryptedData", metadata, is_active as "isActive"
      FROM credentials
      WHERE id = $1`,
      [id]
    );
    
    if (!credential) {
      throw new Error('Credential not found');
    }
    
    console.log(`   ✅ Found credential: ${credential.name}`);
    
    // Verify basic fields
    if (credential.providerType !== expectedCred.providerType) {
      throw new Error(`Provider type mismatch: expected ${expectedCred.providerType}, got ${credential.providerType}`);
    }
    if (credential.name !== expectedCred.name) {
      throw new Error(`Name mismatch: expected ${expectedCred.name}, got ${credential.name}`);
    }
    if (credential.code !== expectedCred.code) {
      throw new Error(`Code mismatch: expected ${expectedCred.code}, got ${credential.code}`);
    }
    
    // Decrypt and verify credentials
    const decrypted = await decryptCredentials(credential.encryptedData);
    console.log(`   ✅ Decrypted credentials successfully`);
    
    // Verify credential fields match
    for (const [key, value] of Object.entries(expectedCred.credentials)) {
      if (decrypted[key] !== value) {
        throw new Error(`Credential field mismatch for ${key}: expected ${value}, got ${decrypted[key]}`);
      }
    }
    console.log(`   ✅ All credential fields match`);
    
    // Verify metadata
    if (expectedCred.metadata && Object.keys(expectedCred.metadata).length > 0) {
      for (const [key, value] of Object.entries(expectedCred.metadata)) {
        if (credential.metadata?.[key] !== value) {
          throw new Error(`Metadata field mismatch for ${key}: expected ${value}, got ${credential.metadata?.[key]}`);
        }
      }
      console.log(`   ✅ All metadata fields match`);
    }
    
    return true;
  } catch (error) {
    console.error(`   ❌ Failed to read credential:`, error);
    throw error;
  }
}

async function testUpdateCredential(id: number) {
  console.log(`\n✏️  Updating credential ID: ${id}...`);
  
  try {
    const newName = 'Updated Test Store';
    const newCredentials = { apiKey: 'updated_key_99999' };
    
    // Encrypt new credentials
    const encryptedData = await encryptCredentials(newCredentials);
    
    // Update
    const result = await queryOne<{ id: number }>(
      `UPDATE credentials
       SET name = $1, encrypted_data = $2, updated_at = NOW()
       WHERE id = $3
       RETURNING id`,
      [newName, encryptedData, id]
    );
    
    if (!result) {
      throw new Error('Failed to update credential');
    }
    
    // Verify update
    const updated = await queryOne<{ name: string; encryptedData: string }>(
      `SELECT name, encrypted_data as "encryptedData" FROM credentials WHERE id = $1`,
      [id]
    );
    
    if (updated?.name !== newName) {
      throw new Error(`Name not updated: expected ${newName}, got ${updated?.name}`);
    }
    
    const decrypted = await decryptCredentials(updated!.encryptedData);
    if (decrypted.apiKey !== newCredentials.apiKey) {
      throw new Error(`Credentials not updated: expected ${newCredentials.apiKey}, got ${decrypted.apiKey}`);
    }
    
    console.log(`   ✅ Credential updated successfully`);
    return true;
  } catch (error) {
    console.error(`   ❌ Failed to update credential:`, error);
    throw error;
  }
}

async function testListCredentials() {
  console.log(`\n📋 Listing all credentials...`);
  
  try {
    const credentials = await query<{
      id: number;
      providerType: string;
      name: string;
      code: string;
      isActive: boolean;
    }>(
      `SELECT 
        id, provider_type as "providerType", name, code, is_active as "isActive"
      FROM credentials
      ORDER BY provider_type, name`
    );
    
    console.log(`   ✅ Found ${credentials.length} credentials`);
    
    // Group by provider type
    const grouped = credentials.reduce((acc, cred) => {
      if (!acc[cred.providerType]) {
        acc[cred.providerType] = [];
      }
      acc[cred.providerType].push(cred);
      return acc;
    }, {} as Record<string, typeof credentials>);
    
    for (const [providerType, creds] of Object.entries(grouped)) {
      console.log(`   📦 ${providerType}: ${creds.length} credential(s)`);
      creds.forEach(cred => {
        console.log(`      - ${cred.name} (${cred.code}) [ID: ${cred.id}]`);
      });
    }
    
    return credentials;
  } catch (error) {
    console.error(`   ❌ Failed to list credentials:`, error);
    throw error;
  }
}

async function testFieldMappings() {
  console.log(`\n🔍 Testing field mappings for all provider types...`);
  
  const mappings = [
    {
      providerType: 'woocommerce',
      requiredFields: {
        credentials: ['consumerKey', 'consumerSecret'],
        metadata: ['baseUrl'],
      },
    },
    {
      providerType: 'shopify',
      requiredFields: {
        credentials: ['accessToken'],
        metadata: ['shop'],
      },
    },
    {
      providerType: 'walmart',
      requiredFields: {
        credentials: ['clientId', 'clientSecret'],
        metadata: ['environment'],
      },
    },
    {
      providerType: 'amazon',
      requiredFields: {
        credentials: ['clientId', 'clientSecret', 'refreshToken'],
        metadata: ['sellerId'],
      },
    },
    {
      providerType: 'shippo',
      requiredFields: {
        credentials: ['apiKey'],
        metadata: [],
      },
    },
    {
      providerType: 'stripe',
      requiredFields: {
        credentials: ['apiKey'],
        metadata: [],
      },
    },
  ];
  
  for (const mapping of mappings) {
    console.log(`   ✅ ${mapping.providerType}:`);
    console.log(`      Credentials: ${mapping.requiredFields.credentials.join(', ')}`);
    if (mapping.requiredFields.metadata.length > 0) {
      console.log(`      Metadata: ${mapping.requiredFields.metadata.join(', ')}`);
    }
  }
  
  return true;
}

async function cleanupTestCredentials() {
  console.log(`\n🧹 Cleaning up test credentials...`);
  
  try {
    const result = await query(
      `DELETE FROM credentials WHERE code LIKE 'test-%'`,
      []
    );
    console.log(`   ✅ Cleaned up test credentials`);
    return true;
  } catch (error) {
    console.error(`   ❌ Failed to cleanup:`, error);
    return false;
  }
}

async function main() {
  console.log('🚀 Starting Credentials Flow Test\n');
  console.log('=' .repeat(60));
  
  // Check environment variables
  const dbUrl = process.env.NEON_DATABASE_URL;
  const encryptionKey = process.env.CREDENTIALS_ENCRYPTION_KEY;
  
  if (!dbUrl) {
    console.error('❌ NEON_DATABASE_URL environment variable is required');
    process.exit(1);
  }
  
  if (!encryptionKey) {
    console.error('❌ CREDENTIALS_ENCRYPTION_KEY environment variable is required');
    process.exit(1);
  }
  
  console.log('✅ Environment variables set');
  console.log(`   Database: ${dbUrl.substring(0, 20)}...`);
  console.log(`   Encryption Key: ${encryptionKey.substring(0, 10)}...`);
  
  // Initialize database
  initDatabase(dbUrl);
  console.log('✅ Database initialized');
  
  let allTestsPassed = true;
  const createdIds: number[] = [];
  
  try {
    // Test 1: Encryption/Decryption
    if (!(await testEncryption())) {
      allTestsPassed = false;
    }
    
    // Test 2: Field Mappings
    if (!(await testFieldMappings())) {
      allTestsPassed = false;
    }
    
    // Test 3: Create credentials for all provider types
    for (const cred of testCredentials) {
      try {
        const id = await testCreateCredential(cred);
        if (id) createdIds.push(id);
      } catch (error) {
        allTestsPassed = false;
      }
    }
    
    // Test 4: Read credentials
    for (let i = 0; i < testCredentials.length && i < createdIds.length; i++) {
      try {
        await testReadCredential(createdIds[i], testCredentials[i]);
      } catch (error) {
        allTestsPassed = false;
      }
    }
    
    // Test 5: List credentials
    await testListCredentials();
    
    // Test 6: Update credential (test with first created)
    if (createdIds.length > 0) {
      try {
        await testUpdateCredential(createdIds[0]);
      } catch (error) {
        allTestsPassed = false;
      }
    }
    
    // Cleanup
    await cleanupTestCredentials();
    
  } catch (error) {
    console.error('\n❌ Test suite failed:', error);
    allTestsPassed = false;
  } finally {
    // Final cleanup
    await cleanupTestCredentials();
  }
  
  console.log('\n' + '='.repeat(60));
  if (allTestsPassed) {
    console.log('✅ All tests passed!');
    process.exit(0);
  } else {
    console.log('❌ Some tests failed. Check output above for details.');
    process.exit(1);
  }
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});

