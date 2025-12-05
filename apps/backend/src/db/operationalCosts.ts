/**
 * Monthly Operational Costs Database Functions
 * 
 * Manages monthly operational expenses like Shopify subscription ($30/month)
 */

import { query, queryOne } from '../db.js';

export interface MonthlyOperationalCost {
  id: number;
  uuid: string;
  storeId: number;
  month: Date; // First day of the month
  costType: string;
  amount: number;
  description: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MonthlyOperationalCostInput {
  storeId: number;
  month: Date; // First day of the month (YYYY-MM-01)
  costType: string;
  amount: number;
  description?: string | null;
  metadata?: Record<string, unknown> | null;
}

/**
 * Upsert monthly operational cost
 */
export async function upsertMonthlyCost(
  input: MonthlyOperationalCostInput
): Promise<MonthlyOperationalCost> {
  // Ensure month is first day of month
  const monthDate = new Date(input.month);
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
      input.storeId,
      monthDate,
      input.costType,
      input.amount,
      input.description || null,
      input.metadata ? JSON.stringify(input.metadata) : null,
    ]
  );

  if (!result) {
    throw new Error('Failed to upsert monthly operational cost');
  }

  return {
    id: result.id,
    uuid: result.uuid,
    storeId: result.store_id,
    month: result.month,
    costType: result.cost_type,
    amount: parseFloat(result.amount),
    description: result.description,
    metadata: result.metadata ? JSON.parse(result.metadata) : null,
    createdAt: result.created_at,
    updatedAt: result.updated_at,
  };
}

/**
 * Get monthly operational costs for a store
 */
export async function getMonthlyCosts(
  storeId: number,
  from?: Date,
  to?: Date
): Promise<MonthlyOperationalCost[]> {
  let sql = `SELECT id, uuid, store_id, month, cost_type, amount, description, metadata, created_at, updated_at
             FROM monthly_operational_costs
             WHERE store_id = $1`;
  const params: unknown[] = [storeId];
  let paramIndex = 2;

  if (from) {
    sql += ` AND month >= $${paramIndex}`;
    params.push(from);
    paramIndex++;
  }

  if (to) {
    sql += ` AND month <= $${paramIndex}`;
    params.push(to);
    paramIndex++;
  }

  sql += ` ORDER BY month DESC, cost_type`;

  const results = await query<{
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
  }>(sql, params);

  return results.map(row => ({
    id: row.id,
    uuid: row.uuid,
    storeId: row.store_id,
    month: row.month,
    costType: row.cost_type,
    amount: parseFloat(row.amount),
    description: row.description,
    metadata: row.metadata ? JSON.parse(row.metadata) : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

/**
 * Get total monthly operational costs for a date range
 */
export async function getMonthlyCostsForDateRange(
  from: Date,
  to: Date,
  storeId?: number
): Promise<number> {
  let sql = `SELECT COALESCE(SUM(amount), 0) as total
             FROM monthly_operational_costs
             WHERE month >= $1 AND month <= $2`;
  const params: unknown[] = [from, to];

  if (storeId) {
    sql += ` AND store_id = $3`;
    params.push(storeId);
  }

  const result = await queryOne<{ total: string }>(sql, params);
  return parseFloat(result?.total || '0');
}

/**
 * Delete monthly operational cost
 */
export async function deleteMonthlyCost(id: number): Promise<boolean> {
  const result = await queryOne<{ id: number }>(
    `DELETE FROM monthly_operational_costs WHERE id = $1 RETURNING id`,
    [id]
  );
  return !!result;
}

