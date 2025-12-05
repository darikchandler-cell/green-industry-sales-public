/**
 * Monthly Operational Costs API Route
 * GET /api/operational-costs - Get monthly operational costs
 * POST /api/operational-costs - Create/update monthly operational cost
 */

import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { z } from 'zod';

const querySchema = z.object({
  storeId: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
});

const createSchema = z.object({
  storeId: z.number(),
  month: z.string(), // YYYY-MM format
  costType: z.string(),
  amount: z.number(),
  description: z.string().optional().nullable(),
  metadata: z.record(z.unknown()).optional().nullable(),
});

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const searchParams = request.nextUrl.searchParams;
    const params = querySchema.parse(Object.fromEntries(searchParams));

    let sql = `SELECT 
      moc.id,
      moc.uuid,
      moc.store_id,
      moc.month,
      moc.cost_type,
      moc.amount,
      moc.description,
      moc.metadata,
      moc.created_at,
      moc.updated_at,
      s.name as store_name,
      s.code as store_code,
      s.platform
    FROM monthly_operational_costs moc
    JOIN stores s ON s.id = moc.store_id
    WHERE 1=1`;
    const queryParams: unknown[] = [];
    let paramIndex = 1;

    if (params.storeId) {
      sql += ` AND moc.store_id = $${paramIndex}`;
      queryParams.push(parseInt(params.storeId, 10));
      paramIndex++;
    }

    if (params.from) {
      sql += ` AND moc.month >= $${paramIndex}::date`;
      queryParams.push(params.from);
      paramIndex++;
    }

    if (params.to) {
      sql += ` AND moc.month <= $${paramIndex}::date`;
      queryParams.push(params.to);
      paramIndex++;
    }

    sql += ` ORDER BY moc.month DESC, moc.cost_type`;

    const costs = await query<{
      id: number;
      uuid: string;
      store_id: number;
      month: Date;
      cost_type: string;
      amount: string;
      description: string | null;
      metadata: string | null;
      created_at: Date;
      updated_at: Date;
      store_name: string;
      store_code: string;
      platform: string;
    }>(sql, queryParams);

    return NextResponse.json({
      success: true,
      data: costs.map(row => ({
        id: row.id,
        uuid: row.uuid,
        storeId: row.store_id,
        month: row.month.toISOString().split('T')[0].substring(0, 7), // YYYY-MM
        costType: row.cost_type,
        amount: parseFloat(row.amount),
        description: row.description,
        metadata: row.metadata ? JSON.parse(row.metadata) : null,
        createdAt: row.created_at.toISOString(),
        updatedAt: row.updated_at.toISOString(),
        store: {
          id: row.store_id,
          name: row.store_name,
          code: row.store_code,
          platform: row.platform,
        },
      })),
    });
  } catch (error) {
    console.error('Error fetching operational costs:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid query parameters', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch operational costs',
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

    // Ensure month is first day of month (YYYY-MM-01)
    const monthDate = new Date(data.month + '-01');
    monthDate.setDate(1);
    monthDate.setHours(0, 0, 0, 0);

    const result = await queryOne<{
      id: number;
      uuid: string;
      store_id: number;
      month: Date;
      cost_type: string;
      amount: string;
      description: string | null;
      metadata: string | null;
      created_at: Date;
      updated_at: Date;
    }>(
      `INSERT INTO monthly_operational_costs (
        store_id, month, cost_type, amount, description, metadata
      )
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (store_id, month, cost_type)
      DO UPDATE SET
        amount = EXCLUDED.amount,
        description = EXCLUDED.description,
        metadata = EXCLUDED.metadata,
        updated_at = NOW()
      RETURNING id, uuid, store_id, month, cost_type, amount, description, metadata, created_at, updated_at`,
      [
        data.storeId,
        monthDate,
        data.costType,
        data.amount,
        data.description || null,
        data.metadata ? JSON.stringify(data.metadata) : null,
      ]
    );

    if (!result) {
      return NextResponse.json(
        { success: false, error: 'Failed to save operational cost' },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        data: {
          id: result.id,
          uuid: result.uuid,
          storeId: result.store_id,
          month: result.month.toISOString().split('T')[0].substring(0, 7), // YYYY-MM
          costType: result.cost_type,
          amount: parseFloat(result.amount),
          description: result.description,
          metadata: result.metadata ? JSON.parse(result.metadata) : null,
          createdAt: result.created_at.toISOString(),
          updatedAt: result.updated_at.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error saving operational cost:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid request data', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to save operational cost',
      },
      { status: 500 }
    );
  }
}

