/**
 * Hetzner Store Association by ID API Route
 * GET /api/hetzner/store-associations/[id] - Get a specific association
 * DELETE /api/hetzner/store-associations/[id] - Delete an association
 * PATCH /api/hetzner/store-associations/[id] - Update an association
 */

import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { protectAPI } from '../../../middleware';
import { z } from 'zod';

const updateSchema = z.object({
  storeId: z.number().int().positive().nullable().optional(),
  allocationPercent: z.number().min(0).max(100).optional(),
  notes: z.string().nullable().optional(),
});

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const { id } = await params;
    const associationId = parseInt(id);

    if (isNaN(associationId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid association ID' },
        { status: 400 }
      );
    }

    const association = await queryOne<{
      id: number;
      uuid: string;
      credential_id: number;
      server_id: string;
      server_name: string | null;
      server_ip: string | null;
      store_id: number | null;
      allocation_percent: string;
      notes: string | null;
      created_at: Date;
      updated_at: Date;
      credential_name: string;
      store_name: string | null;
    }>(
      `SELECT 
        hsa.id,
        hsa.uuid,
        hsa.credential_id,
        hsa.server_id,
        hsa.server_name,
        hsa.server_ip,
        hsa.store_id,
        hsa.allocation_percent,
        hsa.notes,
        hsa.created_at,
        hsa.updated_at,
        c.name as credential_name,
        s.name as store_name
      FROM hetzner_server_store_associations hsa
      JOIN credentials c ON c.id = hsa.credential_id
      LEFT JOIN stores s ON s.id = hsa.store_id
      WHERE hsa.id = $1`,
      [associationId]
    );

    if (!association) {
      return NextResponse.json(
        { success: false, error: 'Association not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        id: association.id,
        uuid: association.uuid,
        credentialId: association.credential_id,
        credentialName: association.credential_name,
        serverId: association.server_id,
        serverName: association.server_name,
        serverIp: association.server_ip,
        storeId: association.store_id,
        storeName: association.store_name,
        allocationPercent: parseFloat(association.allocation_percent),
        notes: association.notes,
        createdAt: association.created_at,
        updatedAt: association.updated_at,
      },
    });
  } catch (error) {
    console.error('Error fetching association:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch association',
      },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const { id } = await params;
    const associationId = parseInt(id);

    if (isNaN(associationId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid association ID' },
        { status: 400 }
      );
    }

    const result = await queryOne<{ id: number }>(
      `DELETE FROM hetzner_server_store_associations WHERE id = $1 RETURNING id`,
      [associationId]
    );

    if (!result) {
      return NextResponse.json(
        { success: false, error: 'Association not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Association deleted successfully',
    });
  } catch (error) {
    console.error('Error deleting association:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete association',
      },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const { id } = await params;
    const associationId = parseInt(id);

    if (isNaN(associationId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid association ID' },
        { status: 400 }
      );
    }

    const body = await request.json();
    const data = updateSchema.parse(body);

    // Check if association exists
    const existing = await queryOne<{ id: number }>(
      `SELECT id FROM hetzner_server_store_associations WHERE id = $1`,
      [associationId]
    );

    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Association not found' },
        { status: 404 }
      );
    }

    // Verify store exists if provided
    if (data.storeId !== undefined && data.storeId !== null) {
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
    }

    // Build update query dynamically
    const updates: string[] = [];
    const queryParams: unknown[] = [];
    let paramIndex = 1;

    if (data.storeId !== undefined) {
      updates.push(`store_id = $${paramIndex}`);
      queryParams.push(data.storeId);
      paramIndex++;
    }

    if (data.allocationPercent !== undefined) {
      updates.push(`allocation_percent = $${paramIndex}`);
      queryParams.push(data.allocationPercent);
      paramIndex++;
    }

    if (data.notes !== undefined) {
      updates.push(`notes = $${paramIndex}`);
      queryParams.push(data.notes);
      paramIndex++;
    }

    if (updates.length === 0) {
      return NextResponse.json(
        { success: false, error: 'No fields to update' },
        { status: 400 }
      );
    }

    updates.push('updated_at = NOW()');
    queryParams.push(associationId);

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
      `UPDATE hetzner_server_store_associations 
       SET ${updates.join(', ')}
       WHERE id = $${paramIndex}
       RETURNING id, uuid, credential_id, server_id, server_name, server_ip, store_id, allocation_percent, notes`,
      queryParams
    );

    if (!result) {
      return NextResponse.json(
        { success: false, error: 'Failed to update association' },
        { status: 500 }
      );
    }

    return NextResponse.json({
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
    });
  } catch (error) {
    console.error('Error updating association:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid request data', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update association',
      },
      { status: 500 }
    );
  }
}

