/**
 * Credentials API Route
 * GET /api/credentials - List credentials
 * POST /api/credentials - Create credential
 */

import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { protectAPI } from '../middleware';
import { encryptCredentials, decryptCredentials } from '@/lib/encryption';
import { z } from 'zod';
import { auth } from '@/lib/auth';

const querySchema = z.object({
  providerType: z.string().optional(),
  isActive: z.string().transform((val) => val === 'true').optional(),
});

const createSchema = z.object({
  providerType: z.enum(['woocommerce', 'shopify', 'walmart', 'amazon', 'shippo', 'stripe']),
  name: z.string().min(1),
  code: z.string().min(1),
  credentials: z.record(z.unknown()),
  metadata: z.record(z.unknown()).optional().nullable(),
  isActive: z.boolean().optional().default(true),
});

const updateSchema = z.object({
  name: z.string().min(1).optional(),
  code: z.string().min(1).optional(),
  credentials: z.record(z.unknown()).optional(),
  metadata: z.record(z.unknown()).optional().nullable(),
  isActive: z.boolean().optional(),
});

export async function GET(request: NextRequest) {
  // Protect API route
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const searchParams = request.nextUrl.searchParams;
    const params = querySchema.parse(Object.fromEntries(searchParams));

    let sql = `
      SELECT 
        id, uuid, provider_type as "providerType", name, code, is_active as "isActive",
        metadata, created_at as "createdAt", updated_at as "updatedAt", created_by as "createdBy"
      FROM credentials
      WHERE 1=1
    `;

    const queryParams: unknown[] = [];
    let paramIndex = 1;

    if (params.providerType) {
      sql += ` AND provider_type = $${paramIndex}`;
      queryParams.push(params.providerType);
      paramIndex++;
    }

    if (params.isActive !== undefined) {
      sql += ` AND is_active = $${paramIndex}`;
      queryParams.push(params.isActive);
      paramIndex++;
    }

    sql += ` ORDER BY provider_type, name`;

    const credentials = await query(sql, queryParams);

    return NextResponse.json({
      success: true,
      data: credentials,
    });
  } catch (error) {
    console.error('Error fetching credentials:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid query parameters', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch credentials',
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  // Protect API route
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const body = await request.json();
    const data = createSchema.parse(body);

    // Check if code already exists for this provider
    const existing = await queryOne<{ id: number }>(
      `SELECT id FROM credentials WHERE provider_type = $1 AND code = $2`,
      [data.providerType, data.code]
    );

    if (existing) {
      return NextResponse.json(
        { success: false, error: `Credential with code "${data.code}" already exists for provider "${data.providerType}"` },
        { status: 400 }
      );
    }

    // Encrypt credentials
    const encryptedData = await encryptCredentials(data.credentials);

    // Get user email for audit
    const session = await auth();
    const userEmail = session?.user?.email || null;

    // Insert
    const result = await queryOne<{ id: number; uuid: string }>(
      `INSERT INTO credentials (
        provider_type, name, code, encrypted_data, metadata, is_active, created_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id, uuid`,
      [
        data.providerType,
        data.name,
        data.code,
        encryptedData,
        data.metadata ? JSON.stringify(data.metadata) : null,
        data.isActive,
        userEmail,
      ]
    );

    if (!result) {
      return NextResponse.json(
        { success: false, error: 'Failed to create credential' },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        data: {
          id: result.id,
          uuid: result.uuid,
          providerType: data.providerType,
          name: data.name,
          code: data.code,
          isActive: data.isActive,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error creating credential:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid request data', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to create credential',
      },
      { status: 500 }
    );
  }
}

