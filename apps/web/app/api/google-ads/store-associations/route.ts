/**
 * Google Ads Store Associations API Route
 * GET /api/google-ads/store-associations - List all store associations
 * POST /api/google-ads/store-associations - Create store association
 */

import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { z } from 'zod';
import { auth } from '@/lib/auth';

const createSchema = z.object({
  credentialId: z.number().int().positive(),
  storeId: z.number().int().positive(),
});

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const searchParams = request.nextUrl.searchParams;
    const credentialId = searchParams.get('credentialId');
    const storeId = searchParams.get('storeId');

    let sql = `
      SELECT 
        gsa.id,
        gsa.uuid,
        gsa.credential_id as "credentialId",
        gsa.store_id as "storeId",
        gsa.created_at as "createdAt",
        gsa.updated_at as "updatedAt",
        c.name as "credentialName",
        c.code as "credentialCode",
        s.name as "storeName",
        s.code as "storeCode",
        s.platform as "storePlatform"
      FROM google_ads_store_associations gsa
      JOIN credentials c ON c.id = gsa.credential_id
      JOIN stores s ON s.id = gsa.store_id
      WHERE 1=1
    `;

    const queryParams: unknown[] = [];
    let paramIndex = 1;

    if (credentialId) {
      sql += ` AND gsa.credential_id = $${paramIndex}`;
      queryParams.push(parseInt(credentialId));
      paramIndex++;
    }

    if (storeId) {
      sql += ` AND gsa.store_id = $${paramIndex}`;
      queryParams.push(parseInt(storeId));
      paramIndex++;
    }

    sql += ` ORDER BY c.name, s.name`;

    const associations = await query(sql, queryParams);

    return NextResponse.json({
      success: true,
      data: associations,
    });
  } catch (error) {
    console.error('Error fetching store associations:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch store associations',
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const body = await request.json();
    const data = createSchema.parse(body);

    // Verify credential exists and is google-ads type
    const credential = await queryOne<{ id: number; providerType: string }>(
      `SELECT id, provider_type as "providerType" FROM credentials WHERE id = $1`,
      [data.credentialId]
    );

    if (!credential) {
      return NextResponse.json(
        { success: false, error: 'Credential not found' },
        { status: 404 }
      );
    }

    if (credential.providerType !== 'google-ads') {
      return NextResponse.json(
        { success: false, error: 'Credential must be of type google-ads' },
        { status: 400 }
      );
    }

    // Verify store exists
    const store = await queryOne<{ id: number }>(
      `SELECT id FROM stores WHERE id = $1`,
      [data.storeId]
    );

    if (!store) {
      return NextResponse.json(
        { success: false, error: 'Store not found' },
        { status: 404 }
      );
    }

    // Check if association already exists
    const existing = await queryOne<{ id: number }>(
      `SELECT id FROM google_ads_store_associations WHERE credential_id = $1 AND store_id = $2`,
      [data.credentialId, data.storeId]
    );

    if (existing) {
      return NextResponse.json(
        { success: false, error: 'Store association already exists' },
        { status: 400 }
      );
    }

    // Create association
    const result = await queryOne<{ id: number; uuid: string }>(
      `INSERT INTO google_ads_store_associations (credential_id, store_id)
       VALUES ($1, $2)
       RETURNING id, uuid`,
      [data.credentialId, data.storeId]
    );

    if (!result) {
      return NextResponse.json(
        { success: false, error: 'Failed to create store association' },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        data: {
          id: result.id,
          uuid: result.uuid,
          credentialId: data.credentialId,
          storeId: data.storeId,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error creating store association:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid request data', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to create store association',
      },
      { status: 500 }
    );
  }
}

