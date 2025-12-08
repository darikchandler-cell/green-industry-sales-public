/**
 * Hetzner Store Associations API Route
 * GET /api/hetzner/store-associations - List all server-to-store associations
 * POST /api/hetzner/store-associations - Create or update a server-to-store association
 */

import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { z } from 'zod';

interface AssociationRow {
  id: number;
  uuid: string;
  credentialId: number;
  serverId: string;
  serverName: string | null;
  serverIp: string | null;
  storeId: number | null;
  allocationPercent: string;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  credentialName: string;
  credentialCode: string;
  storeName: string | null;
  storeCode: string | null;
  storePlatform: string | null;
}

const createSchema = z.object({
  credentialId: z.number().int().positive(),
  serverId: z.string().min(1),
  serverName: z.string().optional(),
  serverIp: z.string().optional().nullable(),
  storeId: z.number().int().positive(), // Required - use DELETE to remove
  allocationPercent: z.number().min(0).max(100).optional().default(100),
  notes: z.string().optional().nullable(),
});

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const searchParams = request.nextUrl.searchParams;
    const credentialId = searchParams.get('credentialId');
    const storeId = searchParams.get('storeId');
    const serverId = searchParams.get('serverId');

    let sql = `
      SELECT 
        hsa.id,
        hsa.uuid,
        hsa.credential_id as "credentialId",
        hsa.server_id as "serverId",
        hsa.server_name as "serverName",
        hsa.server_ip as "serverIp",
        hsa.store_id as "storeId",
        hsa.allocation_percent as "allocationPercent",
        hsa.notes,
        hsa.created_at as "createdAt",
        hsa.updated_at as "updatedAt",
        c.name as "credentialName",
        c.code as "credentialCode",
        s.name as "storeName",
        s.code as "storeCode",
        s.platform as "storePlatform"
      FROM hetzner_server_store_associations hsa
      JOIN credentials c ON c.id = hsa.credential_id
      LEFT JOIN stores s ON s.id = hsa.store_id
      WHERE 1=1
    `;

    const queryParams: unknown[] = [];
    let paramIndex = 1;

    if (credentialId) {
      sql += ` AND hsa.credential_id = $${paramIndex}`;
      queryParams.push(parseInt(credentialId));
      paramIndex++;
    }

    if (storeId) {
      sql += ` AND hsa.store_id = $${paramIndex}`;
      queryParams.push(parseInt(storeId));
      paramIndex++;
    }

    if (serverId) {
      sql += ` AND hsa.server_id = $${paramIndex}`;
      queryParams.push(serverId);
      paramIndex++;
    }

    sql += ` ORDER BY c.name, hsa.server_name`;

    const associations = await query<AssociationRow>(sql, queryParams);

    return NextResponse.json({
      success: true,
      data: associations.map((a) => ({
        ...a,
        allocationPercent: parseFloat(a.allocationPercent),
      })),
    });
  } catch (error) {
    console.error('Error fetching Hetzner store associations:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch associations',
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

    // Verify credential exists and is hetzner type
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

    if (credential.providerType !== 'hetzner') {
      return NextResponse.json(
        { success: false, error: 'Credential must be of type hetzner' },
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

    // Check if this specific server-store combination already exists
    const existing = await queryOne<{ id: number }>(
      `SELECT id FROM hetzner_server_store_associations 
       WHERE credential_id = $1 AND server_id = $2 AND store_id = $3`,
      [data.credentialId, data.serverId, data.storeId]
    );

    if (existing) {
      return NextResponse.json(
        { success: false, error: 'This store is already associated with this server' },
        { status: 409 }
      );
    }

    // Check if the store is already assigned to ANY server (across ALL credentials)
    // A store can only be assigned to ONE server total
    const storeUsedElsewhere = await queryOne<{ server_name: string; credential_name: string }>(
      `SELECT hsa.server_name, c.name as credential_name
       FROM hetzner_server_store_associations hsa
       JOIN credentials c ON c.id = hsa.credential_id
       WHERE hsa.store_id = $1`,
      [data.storeId]
    );

    if (storeUsedElsewhere) {
      return NextResponse.json(
        { 
          success: false, 
          error: `This store is already assigned to server "${storeUsedElsewhere.server_name}" (${storeUsedElsewhere.credential_name})` 
        },
        { status: 409 }
      );
    }

    // Insert new association (multiple stores allowed per server)
    const result = await queryOne<{
      id: number;
      uuid: string;
      credential_id: number;
      server_id: string;
      server_name: string | null;
      server_ip: string | null;
      store_id: number | null;
      allocation_percent: string;
      notes: string | null;
    }>(
      `INSERT INTO hetzner_server_store_associations (
        credential_id, server_id, server_name, server_ip, store_id, allocation_percent, notes
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id, uuid, credential_id, server_id, server_name, server_ip, store_id, allocation_percent, notes`,
      [
        data.credentialId,
        data.serverId,
        data.serverName || null,
        data.serverIp || null,
        data.storeId,
        data.allocationPercent,
        data.notes || null,
      ]
    );

    if (!result) {
      return NextResponse.json(
        { success: false, error: 'Failed to save association' },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        data: {
          id: result.id,
          uuid: result.uuid,
          credentialId: result.credential_id,
          serverId: result.server_id,
          serverName: result.server_name,
          serverIp: result.server_ip,
          storeId: result.store_id,
          allocationPercent: parseFloat(result.allocation_percent),
          notes: result.notes,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error saving Hetzner store association:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid request data', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to save association',
      },
      { status: 500 }
    );
  }
}

