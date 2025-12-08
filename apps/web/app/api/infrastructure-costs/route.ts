/**
 * Infrastructure Costs API Route
 * GET /api/infrastructure-costs - Query infrastructure costs with optional filtering
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../middleware';
import { z } from 'zod';

interface CostRow {
  id: number;
  uuid: string;
  credentialId: number;
  provider: string;
  costType: string;
  month: Date | string;
  amount: string;
  currency: string;
  amountUsd: string | null;
  resourceId: string;
  resourceName: string;
  description: string | null;
  metadata: unknown;
  createdAt: Date;
  updatedAt: Date;
  credentialName: string;
  storeId: number | null;
  allocationPercent: string | null;
  storeName: string | null;
  storeCode: string | null;
}

interface GroupedCostRow {
  groupKey: Date | string;
  groupLabel: string;
  resourceCount: string;
  totalAmount: string;
  currency: string;
  totalUsd: string;
  allocatedTotalUsd: string;
}

const querySchema = z.object({
  provider: z.string().optional(),
  costType: z.string().optional(),
  storeId: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  groupBy: z.enum(['provider', 'costType', 'store', 'month', 'none']).optional().default('none'),
});

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const searchParams = request.nextUrl.searchParams;
    const params = querySchema.parse(Object.fromEntries(searchParams));

    // Base query for individual costs
    if (params.groupBy === 'none') {
      let sql = `
        SELECT 
          ic.id,
          ic.uuid,
          ic.credential_id as "credentialId",
          ic.provider,
          ic.cost_type as "costType",
          ic.month,
          ic.amount,
          ic.currency,
          ic.amount_usd as "amountUsd",
          ic.resource_id as "resourceId",
          ic.resource_name as "resourceName",
          ic.description,
          ic.metadata,
          ic.created_at as "createdAt",
          ic.updated_at as "updatedAt",
          c.name as "credentialName",
          hsa.store_id as "storeId",
          hsa.allocation_percent as "allocationPercent",
          s.name as "storeName",
          s.code as "storeCode"
        FROM infrastructure_costs ic
        LEFT JOIN credentials c ON c.id = ic.credential_id
        LEFT JOIN hetzner_server_store_associations hsa 
          ON ic.resource_id = hsa.server_id 
          AND ic.provider = 'hetzner' 
          AND ic.cost_type = 'server'
        LEFT JOIN stores s ON s.id = hsa.store_id
        WHERE 1=1
      `;

      const queryParams: unknown[] = [];
      let paramIndex = 1;

      if (params.provider) {
        sql += ` AND ic.provider = $${paramIndex}`;
        queryParams.push(params.provider);
        paramIndex++;
      }

      if (params.costType) {
        sql += ` AND ic.cost_type = $${paramIndex}`;
        queryParams.push(params.costType);
        paramIndex++;
      }

      if (params.storeId) {
        sql += ` AND hsa.store_id = $${paramIndex}`;
        queryParams.push(parseInt(params.storeId));
        paramIndex++;
      }

      if (params.from) {
        sql += ` AND ic.month >= $${paramIndex}::date`;
        queryParams.push(params.from);
        paramIndex++;
      }

      if (params.to) {
        sql += ` AND ic.month <= $${paramIndex}::date`;
        queryParams.push(params.to);
        paramIndex++;
      }

      sql += ` ORDER BY ic.month DESC, ic.provider, ic.cost_type, ic.resource_name`;

      const costs = await query<CostRow>(sql, queryParams);

      return NextResponse.json({
        success: true,
        data: costs.map((row) => ({
          ...row,
          month: row.month instanceof Date 
            ? row.month.toISOString().split('T')[0].substring(0, 7) 
            : row.month,
          amount: parseFloat(row.amount),
          amountUsd: row.amountUsd ? parseFloat(row.amountUsd) : null,
          allocationPercent: row.allocationPercent ? parseFloat(row.allocationPercent) : null,
          allocatedAmountUsd: row.amountUsd && row.allocationPercent
            ? parseFloat(row.amountUsd) * parseFloat(row.allocationPercent) / 100
            : parseFloat(row.amountUsd || '0'),
          metadata: row.metadata ? (typeof row.metadata === 'string' ? JSON.parse(row.metadata) : row.metadata) : null,
        })),
      });
    }

    // Grouped queries
    let groupByColumn: string;
    let selectExtra: string;
    let groupByClause: string;
    let orderByClause: string;

    switch (params.groupBy) {
      case 'provider':
        groupByColumn = 'ic.provider';
        selectExtra = 'ic.provider as "groupKey", ic.provider as "groupLabel"';
        groupByClause = 'ic.provider';
        orderByClause = 'total_usd DESC';
        break;
      case 'costType':
        groupByColumn = 'ic.cost_type';
        selectExtra = 'ic.cost_type as "groupKey", ic.cost_type as "groupLabel"';
        groupByClause = 'ic.cost_type';
        orderByClause = 'total_usd DESC';
        break;
      case 'store':
        groupByColumn = 'hsa.store_id';
        selectExtra = 'hsa.store_id as "groupKey", COALESCE(s.name, \'Unassigned\') as "groupLabel"';
        groupByClause = 'hsa.store_id, s.name';
        orderByClause = 'total_usd DESC';
        break;
      case 'month':
        groupByColumn = 'ic.month';
        selectExtra = 'ic.month as "groupKey", TO_CHAR(ic.month, \'YYYY-MM\') as "groupLabel"';
        groupByClause = 'ic.month';
        orderByClause = 'ic.month DESC';
        break;
      default:
        throw new Error('Invalid groupBy parameter');
    }

    let sql = `
      SELECT 
        ${selectExtra},
        COUNT(*) as "resourceCount",
        SUM(ic.amount) as "totalAmount",
        ic.currency,
        SUM(ic.amount_usd) as "totalUsd",
        SUM(
          CASE WHEN hsa.allocation_percent IS NOT NULL 
          THEN ic.amount_usd * hsa.allocation_percent / 100 
          ELSE ic.amount_usd 
          END
        ) as "allocatedTotalUsd"
      FROM infrastructure_costs ic
      LEFT JOIN hetzner_server_store_associations hsa 
        ON ic.resource_id = hsa.server_id 
        AND ic.provider = 'hetzner' 
        AND ic.cost_type = 'server'
      LEFT JOIN stores s ON s.id = hsa.store_id
      WHERE 1=1
    `;

    const queryParams: unknown[] = [];
    let paramIndex = 1;

    if (params.provider) {
      sql += ` AND ic.provider = $${paramIndex}`;
      queryParams.push(params.provider);
      paramIndex++;
    }

    if (params.costType) {
      sql += ` AND ic.cost_type = $${paramIndex}`;
      queryParams.push(params.costType);
      paramIndex++;
    }

    if (params.storeId) {
      sql += ` AND hsa.store_id = $${paramIndex}`;
      queryParams.push(parseInt(params.storeId));
      paramIndex++;
    }

    if (params.from) {
      sql += ` AND ic.month >= $${paramIndex}::date`;
      queryParams.push(params.from);
      paramIndex++;
    }

    if (params.to) {
      sql += ` AND ic.month <= $${paramIndex}::date`;
      queryParams.push(params.to);
      paramIndex++;
    }

    sql += ` GROUP BY ${groupByClause}, ic.currency ORDER BY ${orderByClause}`;

    const costs = await query<GroupedCostRow>(sql, queryParams);

    return NextResponse.json({
      success: true,
      groupBy: params.groupBy,
      data: costs.map((row) => ({
        groupKey: row.groupKey instanceof Date 
          ? row.groupKey.toISOString().split('T')[0] 
          : row.groupKey,
        groupLabel: row.groupLabel,
        resourceCount: parseInt(row.resourceCount),
        totalAmount: parseFloat(row.totalAmount),
        currency: row.currency,
        totalUsd: parseFloat(row.totalUsd),
        allocatedTotalUsd: parseFloat(row.allocatedTotalUsd),
      })),
    });
  } catch (error) {
    console.error('Error fetching infrastructure costs:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid query parameters', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch infrastructure costs',
      },
      { status: 500 }
    );
  }
}

