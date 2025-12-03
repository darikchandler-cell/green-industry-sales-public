/**
 * Metrics API Routes
 * 
 * Endpoints for sales performance metrics and summaries.
 */

import { Router, Request, Response } from 'express';
import { query } from '../../db.js';
import { ValidationError } from '../../utils/errors.js';

const router = Router();

/**
 * GET /metrics
 * List available metrics endpoints
 */
router.get('/', (req: Request, res: Response) => {
  res.json({
    success: true,
    message: 'Metrics API - Available endpoints',
    endpoints: {
      '/metrics/summary': 'GET - Get sales summary for date range (requires: ?from=YYYY-MM-DD&to=YYYY-MM-DD)',
      '/metrics/sku/:normalizedSku': 'GET - Get per-SKU metrics for date range (requires: ?from=YYYY-MM-DD&to=YYYY-MM-DD)',
    },
  });
});

/**
 * GET /metrics/summary
 * Get sales summary for date range
 */
router.get('/summary', async (req: Request, res: Response) => {
  const from = req.query.from as string | undefined;
  const to = req.query.to as string | undefined;
  
  if (!from || !to) {
    throw new ValidationError('from and to query parameters are required (YYYY-MM-DD format)');
  }
  
  const fromDate = new Date(from);
  const toDate = new Date(to);
  
  if (isNaN(fromDate.getTime()) || isNaN(toDate.getTime())) {
    throw new ValidationError('Invalid date format. Use YYYY-MM-DD');
  }
  
  // Get summary from materialized view
  const summary = await query<{
    day: string;
    normalized_sku: string;
    units_sold: string;
    revenue: string;
    cogs: string;
    gross_profit: string;
  }>(
    `SELECT
      day, normalized_sku, units_sold, revenue, cogs, gross_profit
    FROM sku_sales_daily
    WHERE day >= $1 AND day <= $2
    ORDER BY day DESC, revenue DESC`,
    [from, to]
  );
  
  // Aggregate totals
  const totals = summary.reduce((acc, row) => {
    acc.revenue += parseFloat(row.revenue || '0');
    acc.grossProfit += parseFloat(row.gross_profit || '0');
    acc.unitsSold += parseInt(row.units_sold || '0');
    return acc;
  }, { revenue: 0, grossProfit: 0, unitsSold: 0 });
  
  // Top SKUs
  const skuMap = new Map<string, { revenue: number; unitsSold: number; grossProfit: number }>();
  for (const row of summary) {
    const existing = skuMap.get(row.normalized_sku) || { revenue: 0, unitsSold: 0, grossProfit: 0 };
    existing.revenue += parseFloat(row.revenue || '0');
    existing.unitsSold += parseInt(row.units_sold || '0');
    existing.grossProfit += parseFloat(row.gross_profit || '0');
    skuMap.set(row.normalized_sku, existing);
  }
  
  const topSkus = Array.from(skuMap.entries())
    .map(([sku, stats]) => ({ normalizedSku: sku, ...stats }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 10);
  
  res.json({
    success: true,
    data: {
      from,
      to,
      ...totals,
      topSkus,
    },
  });
});

/**
 * GET /metrics/sku/:normalizedSku
 * Get per-SKU metrics for date range
 */
router.get('/sku/:normalizedSku', async (req: Request, res: Response) => {
  const normalizedSku = req.params.normalizedSku.toUpperCase();
  const from = req.query.from as string | undefined;
  const to = req.query.to as string | undefined;
  
  if (!from || !to) {
    throw new ValidationError('from and to query parameters are required');
  }
  
  const metrics = await query<{
    day: string;
    units_sold: string;
    revenue: string;
    cogs: string;
    gross_profit: string;
  }>(
    `SELECT
      day, units_sold, revenue, cogs, gross_profit
    FROM sku_sales_daily
    WHERE normalized_sku = $1 AND day >= $2 AND day <= $3
    ORDER BY day DESC`,
    [normalizedSku, from, to]
  );
  
  const totals = metrics.reduce((acc, row) => {
    acc.revenue += parseFloat(row.revenue || '0');
    acc.grossProfit += parseFloat(row.gross_profit || '0');
    acc.unitsSold += parseInt(row.units_sold || '0');
    return acc;
  }, { revenue: 0, grossProfit: 0, unitsSold: 0 });
  
  res.json({
    success: true,
    data: {
      normalizedSku,
      from,
      to,
      ...totals,
      daily: metrics.map(row => ({
        day: row.day,
        unitsSold: parseInt(row.units_sold || '0'),
        revenue: parseFloat(row.revenue || '0'),
        grossProfit: parseFloat(row.gross_profit || '0'),
      })),
    },
  });
});

export default router;

