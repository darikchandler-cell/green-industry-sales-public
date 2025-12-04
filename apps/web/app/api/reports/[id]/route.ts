/**
 * Custom Report API Route (Individual)
 * GET /api/reports/[id] - Get a specific custom report
 * PUT /api/reports/[id] - Update a custom report
 * DELETE /api/reports/[id] - Delete a custom report
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { z } from 'zod';
import type { ReportConfig } from '@/lib/reports/types';

const updateReportSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  config: z.object({
    name: z.string().optional(),
    description: z.string().optional(),
    dataSource: z.object({
      tables: z.array(z.string()).min(1),
      columns: z.array(z.object({
        table: z.string(),
        column: z.string(),
        alias: z.string().optional(),
        aggregation: z.enum(['SUM', 'COUNT', 'AVG', 'MIN', 'MAX', 'COUNT_DISTINCT']).optional(),
      })).min(1),
      joins: z.array(z.object({
        type: z.enum(['INNER', 'LEFT', 'RIGHT']),
        from: z.object({ table: z.string(), column: z.string() }),
        to: z.object({ table: z.string(), column: z.string() }),
      })).optional(),
      groupBy: z.array(z.string()).optional(),
      orderBy: z.array(z.object({
        column: z.string(),
        direction: z.enum(['ASC', 'DESC']),
      })).optional(),
      limit: z.number().int().positive().max(10000).optional(),
    }),
    filters: z.array(z.object({
      id: z.string(),
      column: z.string(),
      operator: z.enum([
        'equals', 'not_equals', 'contains', 'not_contains', 'starts_with', 'ends_with',
        'greater_than', 'less_than', 'greater_than_or_equal', 'less_than_or_equal',
        'between', 'in', 'not_in', 'is_null', 'is_not_null'
      ]),
      value: z.union([z.string(), z.number(), z.array(z.string()), z.array(z.number()), z.tuple([z.number(), z.number()]), z.null()]),
    })).optional(),
    visualization: z.object({
      type: z.enum(['table', 'line', 'bar', 'pie', 'area', 'scatter', 'heatmap']),
      xAxis: z.string().optional(),
      yAxis: z.array(z.string()).optional(),
      series: z.string().optional(),
      options: z.record(z.unknown()).optional(),
    }),
  }).optional(),
});

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const report = await query<{
      id: number;
      uuid: string;
      user_id: number;
      name: string;
      description: string | null;
      config: ReportConfig;
      created_at: Date;
      updated_at: Date;
    }>(
      `SELECT id, uuid, user_id, name, description, config, created_at, updated_at
       FROM custom_reports
       WHERE uuid = $1 OR id = $1`,
      [params.id]
    );

    if (report.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'Report not found',
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: report[0],
    });
  } catch (error) {
    console.error('Error fetching custom report:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch custom report',
      },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const body = await request.json();
    const updates = updateReportSchema.parse(body);

    // Build update query dynamically
    const updateFields: string[] = [];
    const updateValues: unknown[] = [];
    let paramIndex = 1;

    if (updates.name !== undefined) {
      updateFields.push(`name = $${paramIndex}`);
      updateValues.push(updates.name);
      paramIndex++;
    }

    if (updates.description !== undefined) {
      updateFields.push(`description = $${paramIndex}`);
      updateValues.push(updates.description);
      paramIndex++;
    }

    if (updates.config !== undefined) {
      updateFields.push(`config = $${paramIndex}`);
      updateValues.push(JSON.stringify(updates.config));
      paramIndex++;
    }

    if (updateFields.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'No fields to update',
        },
        { status: 400 }
      );
    }

    updateFields.push(`updated_at = NOW()`);
    updateValues.push(params.id);

    const result = await query<{ id: number }>(
      `UPDATE custom_reports
       SET ${updateFields.join(', ')}
       WHERE uuid = $${paramIndex} OR id = $${paramIndex}
       RETURNING id`,
      updateValues
    );

    if (result.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'Report not found',
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: { id: result[0].id },
    });
  } catch (error) {
    console.error('Error updating custom report:', error);
    
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid report configuration',
          details: error.errors,
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update custom report',
      },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const result = await query<{ id: number }>(
      `DELETE FROM custom_reports
       WHERE uuid = $1 OR id = $1
       RETURNING id`,
      [params.id]
    );

    if (result.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'Report not found',
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: { id: result[0].id },
    });
  } catch (error) {
    console.error('Error deleting custom report:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete custom report',
      },
      { status: 500 }
    );
  }
}


