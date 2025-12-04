/**
 * Report Query API Route
 * POST /api/reports/query - Execute a custom report query
 */

import { NextRequest, NextResponse } from 'next/server';
import { protectAPI } from '../../middleware';
import { buildQuery } from '@/lib/reports/query-builder';
import { executeQuery } from '@/lib/ai/query-executor';
import type { ReportConfig } from '@/lib/reports/types';
import { z } from 'zod';

const querySchema = z.object({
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

export async function POST(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const body = await request.json();
    const { config } = querySchema.parse(body);

    // Build SQL query from configuration
    const { sql, params } = buildQuery(config as ReportConfig);

    // Execute query
    const result = await executeQuery(sql, params);

    return NextResponse.json({
      success: true,
      data: {
        columns: result.columns,
        rows: result.rows,
        rowCount: result.rowCount,
        executionTime: result.executionTime,
        sql: sql, // Include SQL for debugging (optional, can be removed in production)
      },
    });
  } catch (error) {
    console.error('Error executing report query:', error);
    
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
        error: error instanceof Error ? error.message : 'Failed to execute report query',
      },
      { status: 500 }
    );
  }
}


