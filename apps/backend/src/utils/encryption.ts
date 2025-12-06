/**
 * Encryption Utilities
 * 
 * Provides secure encryption/decryption for sensitive credential data.
 * Uses AES-256-GCM for authenticated encryption.
 */

import { createCipheriv, createDecipheriv, randomBytes, scrypt } from 'crypto';
import { promisify } from 'util';

const scryptAsync = promisify(scrypt);
const ALGORITHM = 'aes-256-gcm';
const KEY_LENGTH = 32; // 256 bits
const IV_LENGTH = 16; // 128 bits
const AUTH_TAG_LENGTH = 16; // 128 bits

/**
 * Get encryption key from environment variable
 * Falls back to a default key if not set (for development only)
 */
async function getEncryptionKey(): Promise<Buffer> {
  const keyString = process.env.CREDENTIALS_ENCRYPTION_KEY?.trim();
  
  if (!keyString) {
    // In production, this should always be set
    // However, if we throw errors, we crash the endpoint.
    // If the env var is missing in prod, it's a configuration error.
    if (process.env.NODE_ENV === 'production') {
        // Log the error but maybe fallback to a consistent key derived from something else to avoid total crash?
        // No, security first. If key is missing, we can't decrypt.
      console.error('CRITICAL: CREDENTIALS_ENCRYPTION_KEY is missing in production!');
      throw new Error('Server configuration error: Encryption key missing');
    }
    // Development fallback - DO NOT USE IN PRODUCTION
    const defaultKey = 'dev-key-change-in-production-' + (process.env.NEON_DATABASE_URL || 'default');
    return (await scryptAsync(defaultKey, 'salt', KEY_LENGTH)) as Buffer;
  }
  
  // If key is provided as hex string, convert it
  if (keyString.length === 64) {
    try {
      return Buffer.from(keyString, 'hex');
    } catch {
      // Fall through to derive from string
    }
  }
  
  // Derive key from string using scrypt
  return (await scryptAsync(keyString, 'credentials-salt', KEY_LENGTH)) as Buffer;
}

/**
 * Encrypt sensitive data
 * Returns base64-encoded string: iv:encrypted_data:auth_tag
 */
export async function encrypt(plaintext: string): Promise<string> {
  const key = await getEncryptionKey();
  const iv = randomBytes(IV_LENGTH);
  
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  
  const authTag = cipher.getAuthTag();
  
  // Combine: iv:encrypted:authTag
  const combined = Buffer.concat([iv, encrypted, authTag]);
  
  return combined.toString('base64');
}

/**
 * Decrypt encrypted data
 * Expects base64-encoded string: iv:encrypted_data:auth_tag
 */
export async function decrypt(encryptedBase64: string): Promise<string> {
  try {
    const key = await getEncryptionKey();
    const combined = Buffer.from(encryptedBase64, 'base64');
    
    // Validate length
    if (combined.length < IV_LENGTH + AUTH_TAG_LENGTH) {
        throw new Error('Invalid encrypted data length');
    }

    // Extract components
    const iv = combined.subarray(0, IV_LENGTH);
    const authTag = combined.subarray(combined.length - AUTH_TAG_LENGTH);
    const encrypted = combined.subarray(IV_LENGTH, combined.length - AUTH_TAG_LENGTH);
    
    const decipher = createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);
    
    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]);
    
    return decrypted.toString('utf8');
  } catch (error) {
    console.error('Decryption failed:', error);
    throw new Error('Failed to decrypt credentials. The encryption key may have changed or the data is corrupt.');
  }
}

/**
 * Encrypt a credentials object
 */
export async function encryptCredentials(credentials: Record<string, unknown>): Promise<string> {
  const json = JSON.stringify(credentials);
  return encrypt(json);
}

/**
 * Decrypt credentials and parse as JSON
 */
export async function decryptCredentials(encryptedData: string): Promise<Record<string, unknown>> {
  const json = await decrypt(encryptedData);
  return JSON.parse(json);
}
