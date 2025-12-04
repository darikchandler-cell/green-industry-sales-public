/**
 * Credentials API Route
 * GET /api/credentials/[id] - Get single credential with decrypted data
 * PUT /api/credentials/[id] - Update credential
 * DELETE /api/credentials/[id] - Delete credential (hard delete)
 */

import { NextRequest, NextResponse } from 'next/server';
import { queryOne, query } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { encryptCredentials, decryptCredentials } from '@/lib/encryption';
import { clearAICredentialsCache } from '@/lib/ai/credentials-loader';
import { z } from 'zod';
import { auth } from '@/lib/auth';

const updateSchema = z.object({
  name: z.string().min(1).optional(),
  code: z.string().min(1).optional(),
  credentials: z.record(z.unknown()).optional(),
  metadata: z.record(z.unknown()).optional().nullable(),
  isActive: z.boolean().optional(),
});

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  // Protect API route
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const id = parseInt(params.id);

    if (isNaN(id)) {
      return NextResponse.json(
        { success: false, error: 'Invalid credential ID' },
        { status: 400 }
      );
    }

    const credential = await queryOne<{
      id: number;
      uuid: string;
      providerType: string;
      name: string;
      code: string;
      isActive: boolean;
      encryptedData: string;
      metadata: Record<string, unknown> | null;
      createdAt: Date;
      updatedAt: Date;
      createdBy: string | null;
    }>(
      `SELECT 
        id, uuid, provider_type as "providerType", name, code, is_active as "isActive",
        encrypted_data as "encryptedData", metadata, 
        created_at as "createdAt", updated_at as "updatedAt", created_by as "createdBy"
      FROM credentials
      WHERE id = $1`,
      [id]
    );

    if (!credential) {
      return NextResponse.json(
        { success: false, error: 'Credential not found' },
        { status: 404 }
      );
    }

    // Decrypt credentials with better error handling
    let decrypted: Record<string, unknown>;
    let decryptionError: string | null = null;
    
    try {
      decrypted = await decryptCredentials(credential.encryptedData);
    } catch (error) {
      console.error('Decryption error:', error);
      decryptionError = error instanceof Error ? error.message : 'Failed to decrypt credentials';
      
      // If decryption fails, return empty credentials object but still allow viewing metadata
      // This allows users to edit and re-enter credentials
      decrypted = {};
      
      // Check if it's an encryption key mismatch
      if (decryptionError.includes('Invalid encryption key') || decryptionError.includes('Unsupported state')) {
        decryptionError = 'Encryption key mismatch. Credentials cannot be decrypted. Please verify CREDENTIALS_ENCRYPTION_KEY is set correctly in production environment.';
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        ...credential,
        credentials: decrypted,
        decryptionError, // Include error so UI can display it
      },
    });
  } catch (error) {
    console.error('Error fetching credential:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch credential',
      },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  // Protect API route
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const id = parseInt(params.id);

    if (isNaN(id)) {
      return NextResponse.json(
        { success: false, error: 'Invalid credential ID' },
        { status: 400 }
      );
    }

    const body = await request.json();
    const data = updateSchema.parse(body);

    // Check if credential exists
    const existing = await queryOne<{ id: number; providerType: string }>(
      `SELECT id, provider_type as "providerType" FROM credentials WHERE id = $1`,
      [id]
    );

    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Credential not found' },
        { status: 404 }
      );
    }

    // If code is being changed, check for conflicts
    if (data.code) {
      const existingWithCode = await queryOne<{ id: number; providerType: string }>(
        `SELECT id, provider_type as "providerType" FROM credentials WHERE code = $1 AND id != $2`,
        [data.code, id]
      );

      if (existingWithCode) {
        return NextResponse.json(
          {
            success: false,
            error: `Credential with code "${data.code}" already exists for provider "${existingWithCode.providerType}"`,
          },
          { status: 400 }
        );
      }
    }

    // Build update query dynamically
    const updates: string[] = [];
    const queryParams: unknown[] = [];
    let paramIndex = 1;

    if (data.name !== undefined) {
      updates.push(`name = $${paramIndex}`);
      queryParams.push(data.name);
      paramIndex++;
    }

    if (data.code !== undefined) {
      updates.push(`code = $${paramIndex}`);
      queryParams.push(data.code);
      paramIndex++;
    }

    if (data.credentials !== undefined) {
      // Only update credentials if they're not empty
      // Empty object means user didn't want to change credentials
      const hasCredentials = data.credentials && Object.keys(data.credentials).length > 0;
      if (hasCredentials) {
        const encryptedData = await encryptCredentials(data.credentials);
        updates.push(`encrypted_data = $${paramIndex}`);
        queryParams.push(encryptedData);
        paramIndex++;
      }
    }

    if (data.metadata !== undefined) {
      updates.push(`metadata = $${paramIndex}`);
      queryParams.push(data.metadata ? JSON.stringify(data.metadata) : null);
      paramIndex++;
    }

    if (data.isActive !== undefined) {
      updates.push(`is_active = $${paramIndex}`);
      queryParams.push(data.isActive);
      paramIndex++;
    }

    if (updates.length === 0) {
      return NextResponse.json(
        { success: false, error: 'No fields to update' },
        { status: 400 }
      );
    }

    // Get user email for audit
    const session = await auth();
    const userEmail = session?.user?.email || null;

    updates.push(`updated_at = NOW()`);
    updates.push(`created_by = $${paramIndex}`);
    queryParams.push(userEmail);
    paramIndex++;

    queryParams.push(id);

    const result = await queryOne<{ id: number }>(
      `UPDATE credentials
       SET ${updates.join(', ')}
       WHERE id = $${paramIndex}
       RETURNING id`,
      queryParams
    );

    if (!result) {
      return NextResponse.json(
        { success: false, error: 'Failed to update credential' },
        { status: 500 }
      );
    }

    // Clear AI credentials cache if this is an AI provider credential
    if (['openai', 'groq', 'huggingface', 'gemini'].includes(existing.providerType)) {
      clearAICredentialsCache();
    }

    return NextResponse.json({
      success: true,
      data: { id: result.id },
    });
  } catch (error) {
    console.error('Error updating credential:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid request data', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update credential',
      },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  // Protect API route
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const id = parseInt(params.id);

    if (isNaN(id)) {
      return NextResponse.json(
        { success: false, error: 'Invalid credential ID' },
        { status: 400 }
      );
    }

    // Hard delete
    const result = await queryOne<{ id: number }>(
      `DELETE FROM credentials
       WHERE id = $1
       RETURNING id`,
      [id]
    );

    if (!result) {
      return NextResponse.json(
        { success: false, error: 'Credential not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: { id: result.id },
    });
  } catch (error) {
    console.error('Error deleting credential:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete credential',
      },
      { status: 500 }
    );
  }
}

