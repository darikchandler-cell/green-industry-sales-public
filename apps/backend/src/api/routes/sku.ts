/**
 * SKU API Routes
 * 
 * Endpoints for SKU search and details.
 */

import { Router, Request, Response } from 'express';
import { query, queryOne } from '../../db.js';
import { APIError, ValidationError } from '../../utils/errors.js';

const router = Router();

/**
 * GET /sku/search
 * Search SKUs by normalized/raw SKU or title
 */
router.get('/search', async (req: Request, res: Response) => {
  const q = req.query.q as string | undefined;
  const limit = req.query.limit ? parseInt(req.query.limit as string) : 50;
  
  if (!q || q.length < 2) {
    throw new ValidationError('Query parameter q is required and must be at least 2 characters');
  }
  
  if (limit > 100) {
    throw new ValidationError('Limit cannot exceed 100');
  }
  
  const searchTerm = `%${q.toUpperCase()}%`;
  
  const results = await query<{
    normalized_sku: string;
    raw_example_sku: string;
    title: string;
  }>(
    `SELECT DISTINCT
      sc.normalized_sku, sc.raw_example_sku, sc.title
    FROM sku_catalog sc
    LEFT JOIN sku_aliases sa ON sa.normalized_sku = sc.normalized_sku
    WHERE sc.normalized_sku LIKE $1
       OR sc.raw_example_sku ILIKE $2
       OR sa.raw_sku ILIKE $2
       OR sc.title ILIKE $2
    ORDER BY sc.normalized_sku
    LIMIT $3`,
    [searchTerm, `%${q}%`, limit]
  );
  
  res.json({
    success: true,
    data: results.map(row => ({
      normalizedSku: row.normalized_sku,
      rawExampleSku: row.raw_example_sku,
      title: row.title,
    })),
  });
});

/**
 * GET /sku/:normalizedSku
 * Get SKU details with aggregated stats
 */
router.get('/:normalizedSku', async (req: Request, res: Response) => {
  const normalizedSku = req.params.normalizedSku.toUpperCase();
  
  const sku = await queryOne<{
    normalized_sku: string;
    raw_example_sku: string;
    title: string;
  }>(
    `SELECT normalized_sku, raw_example_sku, title
     FROM sku_catalog
     WHERE normalized_sku = $1`,
    [normalizedSku]
  );
  
  if (!sku) {
    throw new APIError('SKU not found', 404);
  }
  
  // Get all aliases
  const aliases = await query<{ raw_sku: string }>(
    `SELECT raw_sku
     FROM sku_aliases
     WHERE normalized_sku = $1
     ORDER BY raw_sku`,
    [normalizedSku]
  );
  
  // Get aggregated stats
  const stats = await queryOne<{
    total_units: string;
    total_revenue: string;
    total_profit: string;
    last_sold: Date;
  }>(
    `SELECT
      SUM(oi.quantity) as total_units,
      SUM(oi.line_total) as total_revenue,
      MAX(o.placed_at) as last_sold
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    WHERE oi.normalized_sku = $1`,
    [normalizedSku]
  );
  
  res.json({
    success: true,
    data: {
      normalizedSku: sku.normalized_sku,
      rawExampleSku: sku.raw_example_sku,
      title: sku.title,
      aliases: aliases.map(a => a.raw_sku),
      stats: {
        totalUnits: parseInt(stats?.total_units || '0'),
        totalRevenue: parseFloat(stats?.total_revenue || '0'),
        lastSold: stats?.last_sold || null,
      },
    },
  });
});

export default router;

