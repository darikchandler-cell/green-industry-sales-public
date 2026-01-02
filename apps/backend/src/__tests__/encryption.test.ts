/**
 * Encryption Utility Tests
 */

import { encrypt, decrypt, encryptCredentials, decryptCredentials } from '../utils/encryption.js';

// Mock environment variable
const originalEnv = process.env.CREDENTIALS_ENCRYPTION_KEY;

describe('Encryption Utilities', () => {
  beforeEach(() => {
    // Set a test encryption key
    process.env.CREDENTIALS_ENCRYPTION_KEY = 'test-encryption-key-for-unit-tests-12345';
  });

  afterEach(() => {
    // Restore original env
    if (originalEnv) {
      process.env.CREDENTIALS_ENCRYPTION_KEY = originalEnv;
    } else {
      delete process.env.CREDENTIALS_ENCRYPTION_KEY;
    }
  });

  describe('encrypt and decrypt', () => {
    test('should encrypt and decrypt plaintext successfully', async () => {
      const plaintext = 'sensitive-data-123';
      
      const encrypted = await encrypt(plaintext);
      const decrypted = await decrypt(encrypted);
      
      expect(decrypted).toBe(plaintext);
    });

    test('should produce different encrypted values for same input', async () => {
      const plaintext = 'same-input';
      
      const encrypted1 = await encrypt(plaintext);
      const encrypted2 = await encrypt(plaintext);
      
      // Should be different due to random IV
      expect(encrypted1).not.toBe(encrypted2);
      
      // But both should decrypt to same value
      expect(await decrypt(encrypted1)).toBe(plaintext);
      expect(await decrypt(encrypted2)).toBe(plaintext);
    });

    test('should handle empty string', async () => {
      const plaintext = '';
      
      const encrypted = await encrypt(plaintext);
      const decrypted = await decrypt(encrypted);
      
      expect(decrypted).toBe(plaintext);
    });

    test('should handle special characters', async () => {
      const plaintext = 'test@example.com!@#$%^&*()';
      
      const encrypted = await encrypt(plaintext);
      const decrypted = await decrypt(encrypted);
      
      expect(decrypted).toBe(plaintext);
    });

    test('should handle unicode characters', async () => {
      const plaintext = '测试数据 🚀 émoji';
      
      const encrypted = await encrypt(plaintext);
      const decrypted = await decrypt(encrypted);
      
      expect(decrypted).toBe(plaintext);
    });

    test('should handle long strings', async () => {
      const plaintext = 'a'.repeat(10000);
      
      const encrypted = await encrypt(plaintext);
      const decrypted = await decrypt(encrypted);
      
      expect(decrypted).toBe(plaintext);
    });

    test('should throw error on invalid encrypted data', async () => {
      await expect(decrypt('invalid-base64')).rejects.toThrow();
    });

    test('should throw error on corrupted encrypted data', async () => {
      const plaintext = 'test-data';
      const encrypted = await encrypt(plaintext);
      
      // Corrupt the encrypted data
      const corrupted = encrypted.slice(0, -5) + 'XXXXX';
      
      await expect(decrypt(corrupted)).rejects.toThrow();
    });

    test('should throw error on too short encrypted data', async () => {
      // Create a base64 string that's too short
      const shortData = Buffer.from('short').toString('base64');
      
      // The error gets wrapped in a generic message, so check for any error
      await expect(decrypt(shortData)).rejects.toThrow();
    });
  });

  describe('encryptCredentials and decryptCredentials', () => {
    test('should encrypt and decrypt credentials object', async () => {
      const credentials = {
        apiKey: 'test-api-key',
        secret: 'test-secret',
        url: 'https://example.com',
      };
      
      const encrypted = await encryptCredentials(credentials);
      const decrypted = await decryptCredentials(encrypted);
      
      expect(decrypted).toEqual(credentials);
    });

    test('should handle nested objects', async () => {
      const credentials = {
        apiKey: 'test-key',
        config: {
          timeout: 5000,
          retries: 3,
        },
      };
      
      const encrypted = await encryptCredentials(credentials);
      const decrypted = await decryptCredentials(encrypted);
      
      expect(decrypted).toEqual(credentials);
    });

    test('should handle arrays in credentials', async () => {
      const credentials = {
        scopes: ['read', 'write'],
        tags: ['production', 'api'],
      };
      
      const encrypted = await encryptCredentials(credentials);
      const decrypted = await decryptCredentials(encrypted);
      
      expect(decrypted).toEqual(credentials);
    });

    test('should handle empty credentials object', async () => {
      const credentials = {};
      
      const encrypted = await encryptCredentials(credentials);
      const decrypted = await decryptCredentials(encrypted);
      
      expect(decrypted).toEqual(credentials);
    });

    test('should throw error on invalid JSON in decrypted data', async () => {
      // Encrypt invalid JSON (shouldn't happen in practice, but test error handling)
      const plaintext = 'not-valid-json';
      const encrypted = await encrypt(plaintext);
      
      // Try to decrypt as credentials (will fail JSON parsing)
      await expect(decryptCredentials(encrypted)).rejects.toThrow();
    });
  });

  describe('encryption key handling', () => {
    test('should throw error in production if key is missing', async () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';
      delete process.env.CREDENTIALS_ENCRYPTION_KEY;
      
      await expect(encrypt('test')).rejects.toThrow('Encryption key missing');
      
      process.env.NODE_ENV = originalEnv;
    });

    test('should use hex key if 64 characters long', async () => {
      const hexKey = 'a'.repeat(64); // 64 hex characters
      process.env.CREDENTIALS_ENCRYPTION_KEY = hexKey;
      
      const plaintext = 'test-data';
      const encrypted = await encrypt(plaintext);
      const decrypted = await decrypt(encrypted);
      
      expect(decrypted).toBe(plaintext);
    });

    test('should derive key from string if not hex', async () => {
      process.env.CREDENTIALS_ENCRYPTION_KEY = 'my-secret-key';
      
      const plaintext = 'test-data';
      const encrypted = await encrypt(plaintext);
      const decrypted = await decrypt(encrypted);
      
      expect(decrypted).toBe(plaintext);
    });
  });

  describe('security properties', () => {
    test('should use authenticated encryption (GCM)', async () => {
      const plaintext = 'test-data';
      const encrypted = await encrypt(plaintext);
      
      // GCM includes auth tag, so tampering should be detected
      const buffer = Buffer.from(encrypted, 'base64');
      buffer[0] = (buffer[0] + 1) % 256; // Tamper with first byte
      const tampered = buffer.toString('base64');
      
      await expect(decrypt(tampered)).rejects.toThrow();
    });

    test('should use unique IV for each encryption', async () => {
      const plaintext = 'same-input';
      const encrypted1 = await encrypt(plaintext);
      const encrypted2 = await encrypt(plaintext);
      
      // Extract IVs (first 16 bytes)
      const iv1 = Buffer.from(encrypted1, 'base64').subarray(0, 16);
      const iv2 = Buffer.from(encrypted2, 'base64').subarray(0, 16);
      
      // IVs should be different
      expect(iv1.equals(iv2)).toBe(false);
    });
  });
});

