/**
 * Custom Reports API Route
 * GET /api/reports - List all custom reports for the current user
 * POST /api/reports - Create a new custom report
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../middleware';
import { z } from 'zod';
import type { ReportConfig } from '@/lib/reports/types';

const createReportSchema = z.object({
  name: z.string().min(1),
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
  }),
});

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    // Get user ID from session (you'll need to implement this based on your auth system)
    // For now, we'll get all reports - you should filter by user_id
    const reports = await query<{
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
       ORDER BY updated_at DESC`
    );

    return NextResponse.json({
      success: true,
      data: reports,
    });
  } catch (error) {
    console.error('Error fetching custom reports:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch custom reports',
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
    const { name, description, config } = createReportSchema.parse(body);

    // Get user ID from session (you'll need to implement this based on your auth system)
    // For now, using a placeholder - replace with actual user ID
    const userId = 1; // TODO: Get from session

    const result = await query<{ id: number; uuid: string }>(
      `INSERT INTO custom_reports (user_id, name, description, config)
       VALUES ($1, $2, $3, $4)
       RETURNING id, uuid`,
      [userId, name, description || null, JSON.stringify(config)]
    );

    if (result.length === 0) {
      throw new Error('Failed to create report');
    }

    return NextResponse.json({
      success: true,
      data: result[0],
    }, { status: 201 });
  } catch (error) {
    console.error('Error creating custom report:', error);
    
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
        error: error instanceof Error ? error.message : 'Failed to create custom report',
      },
      { status: 500 }
    );
  }
}


