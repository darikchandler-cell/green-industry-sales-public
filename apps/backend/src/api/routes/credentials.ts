/**
 * Credentials API Routes
 * 
 * Endpoints for managing encrypted API credentials.
 * All sensitive data is encrypted at rest.
 */

import { Router, Request, Response } from 'express';
import { query, queryOne } from '../../db.js';
import { APIError, ValidationError } from '../../utils/errors.js';
import { encryptCredentials, decryptCredentials } from '../../utils/encryption.js';

const router = Router();

interface Credential {
  id: number;
  uuid: string;
  providerType: string;
  name: string;
  code: string;
  isActive: boolean;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string | null;
}

interface CredentialWithDecrypted extends Credential {
  credentials: Record<string, unknown>;
}

/**
 * GET /credentials
 * List all credentials (without decrypted data)
 */
router.get('/', async (req: Request, res: Response) => {
  const providerType = req.query.providerType as string | undefined;
  const isActive = req.query.isActive !== undefined 
    ? req.query.isActive === 'true' 
    : undefined;
  
  let sql = `
    SELECT 
      id, uuid, provider_type as "providerType", name, code, is_active as "isActive",
      metadata, created_at as "createdAt", updated_at as "updatedAt", created_by as "createdBy"
    FROM credentials
    WHERE 1=1
  `;
  
  const params: unknown[] = [];
  let paramIndex = 1;
  
  if (providerType) {
    sql += ` AND provider_type = $${paramIndex}`;
    params.push(providerType);
    paramIndex++;
  }
  
  if (isActive !== undefined) {
    sql += ` AND is_active = $${paramIndex}`;
    params.push(isActive);
    paramIndex++;
  }
  
  sql += ` ORDER BY provider_type, name`;
  
  const credentials = await query<Credential>(sql, params);
  
  res.json({
    success: true,
    data: credentials,
  });
});

/**
 * GET /credentials/:id
 * Get single credential with decrypted data
 */
router.get('/:id', async (req: Request, res: Response) => {
  const id = parseInt(req.params.id);
  
  if (isNaN(id)) {
    throw new ValidationError('Invalid credential ID');
  }
  
  const credential = await queryOne<Credential & { encryptedData: string }>(
    `SELECT 
      id, uuid, provider_type as "providerType", name, code, is_active as "isActive",
      encrypted_data as "encryptedData", metadata, 
      created_at as "createdAt", updated_at as "updatedAt", created_by as "createdBy"
    FROM credentials
    WHERE id = $1`,
    [id]
  );
  
  if (!credential) {
    throw new APIError('Credential not found', 404);
  }
  
  // Decrypt credentials
  const decrypted = await decryptCredentials(credential.encryptedData);
  
  const result: CredentialWithDecrypted = {
    id: credential.id,
    uuid: credential.uuid,
    providerType: credential.providerType,
    name: credential.name,
    code: credential.code,
    isActive: credential.isActive,
    metadata: credential.metadata,
    createdAt: credential.createdAt,
    updatedAt: credential.updatedAt,
    createdBy: credential.createdBy,
    credentials: decrypted,
  };
  
  res.json({
    success: true,
    data: result,
  });
});

/**
 * POST /credentials
 * Create new credential
 */
router.post('/', async (req: Request, res: Response) => {
  const { providerType, name, code, credentials, metadata, isActive } = req.body;
  
  if (!providerType || !name || !code || !credentials) {
    throw new ValidationError('Missing required fields: providerType, name, code, credentials');
  }
  
  // Validate provider type
  const validProviders = ['woocommerce', 'shopify', 'walmart', 'amazon', 'shippo', 'stripe', 'google-ads'];
  if (!validProviders.includes(providerType)) {
    throw new ValidationError(`Invalid provider type. Must be one of: ${validProviders.join(', ')}`);
  }
  
  // Check if code already exists for this provider
  const existing = await queryOne<{ id: number }>(
    `SELECT id FROM credentials WHERE provider_type = $1 AND code = $2`,
    [providerType, code]
  );
  
  if (existing) {
    throw new ValidationError(`Credential with code "${code}" already exists for provider "${providerType}"`);
  }

  // Check for duplicate credentials (same baseUrl for WooCommerce, same shop for Shopify)
  if (providerType === 'woocommerce' && credentials.baseUrl) {
    const baseUrl = (credentials.baseUrl as string).toLowerCase().trim().replace(/\/$/, '');
    const duplicate = await queryOne<{ id: number; code: string }>(
      `SELECT id, code FROM credentials 
       WHERE provider_type = 'woocommerce' 
         AND LOWER(TRIM(metadata->>'baseUrl')) = $1
         AND metadata->>'baseUrl' IS NOT NULL`,
      [baseUrl]
    );
    if (duplicate) {
      throw new ValidationError(`Credentials for baseUrl "${credentials.baseUrl}" already exist (code: "${duplicate.code}"). Each store can only have one set of credentials.`);
    }
  } else if (providerType === 'shopify' && credentials.shop) {
    const shop = (credentials.shop as string).toLowerCase().trim().replace(/\.myshopify\.com$/, '');
    const duplicate = await queryOne<{ id: number; code: string }>(
      `SELECT id, code FROM credentials 
       WHERE provider_type = 'shopify' 
         AND LOWER(TRIM(REPLACE(metadata->>'shop', '.myshopify.com', ''))) = $1
         AND metadata->>'shop' IS NOT NULL`,
      [shop]
    );
    if (duplicate) {
      throw new ValidationError(`Credentials for shop "${credentials.shop}" already exist (code: "${duplicate.code}"). Each store can only have one set of credentials.`);
    }
  }
  
  // Encrypt credentials
  const encryptedData = await encryptCredentials(credentials);
  
  // Insert
  const result = await queryOne<{ id: number; uuid: string }>(
    `INSERT INTO credentials (
      provider_type, name, code, encrypted_data, metadata, is_active, created_by
    ) VALUES ($1, $2, $3, $4, $5, $6, $7)
    RETURNING id, uuid`,
    [
      providerType,
      name,
      code,
      encryptedData,
      metadata ? JSON.stringify(metadata) : null,
      isActive !== undefined ? isActive : true,
      req.headers['x-user-email'] || null, // Get from auth header if available
    ]
  );
  
  if (!result) {
    throw new APIError('Failed to create credential');
  }
  
  res.status(201).json({
    success: true,
    data: {
      id: result.id,
      uuid: result.uuid,
      providerType,
      name,
      code,
      isActive: isActive !== undefined ? isActive : true,
    },
  });
});

/**
 * PUT /credentials/:id
 * Update existing credential
 */
router.put('/:id', async (req: Request, res: Response) => {
  const id = parseInt(req.params.id);
  
  if (isNaN(id)) {
    throw new ValidationError('Invalid credential ID');
  }
  
  const { name, code, credentials, metadata, isActive } = req.body;
  
  // Check if credential exists
  const existing = await queryOne<{ id: number }>(
    `SELECT id FROM credentials WHERE id = $1`,
    [id]
  );
  
  if (!existing) {
    throw new APIError('Credential not found', 404);
  }
  
  // If code is being changed, check for conflicts
  if (code) {
    const existingWithCode = await queryOne<{ id: number; providerType: string }>(
      `SELECT id, provider_type as "providerType" FROM credentials WHERE code = $1 AND id != $2`,
      [code, id]
    );
    
    if (existingWithCode) {
      throw new ValidationError(`Credential with code "${code}" already exists for provider "${existingWithCode.providerType}"`);
    }
  }
  
  // Build update query dynamically
  const updates: string[] = [];
  const params: unknown[] = [];
  let paramIndex = 1;
  
  if (name !== undefined) {
    updates.push(`name = $${paramIndex}`);
    params.push(name);
    paramIndex++;
  }
  
  if (code !== undefined) {
    updates.push(`code = $${paramIndex}`);
    params.push(code);
    paramIndex++;
  }
  
  if (credentials !== undefined) {
    const encryptedData = await encryptCredentials(credentials);
    updates.push(`encrypted_data = $${paramIndex}`);
    params.push(encryptedData);
    paramIndex++;
  }
  
  if (metadata !== undefined) {
    updates.push(`metadata = $${paramIndex}`);
    params.push(metadata ? JSON.stringify(metadata) : null);
    paramIndex++;
  }
  
  if (isActive !== undefined) {
    updates.push(`is_active = $${paramIndex}`);
    params.push(isActive);
    paramIndex++;
  }
  
  if (updates.length === 0) {
    throw new ValidationError('No fields to update');
  }
  
  updates.push(`updated_at = NOW()`);
  updates.push(`created_by = $${paramIndex}`);
  params.push(req.headers['x-user-email'] || null);
  paramIndex++;
  
  params.push(id);
  
  const result = await queryOne<{ id: number }>(
    `UPDATE credentials
     SET ${updates.join(', ')}
     WHERE id = $${paramIndex}
     RETURNING id`,
    params
  );
  
  if (!result) {
    throw new APIError('Failed to update credential');
  }
  
  res.json({
    success: true,
    data: { id: result.id },
  });
});

/**
 * DELETE /credentials/:id
 * Delete credential (hard delete)
 */
router.delete('/:id', async (req: Request, res: Response) => {
  const id = parseInt(req.params.id);
  
  if (isNaN(id)) {
    throw new ValidationError('Invalid credential ID');
  }
  
  // Hard delete
  const result = await queryOne<{ id: number }>(
    `DELETE FROM credentials
     WHERE id = $1
     RETURNING id`,
    [id]
  );
  
  if (!result) {
    throw new APIError('Credential not found', 404);
  }
  
  res.json({
    success: true,
    data: { id: result.id },
  });
});

export default router;

