/**
 * Shared constants for order status filtering
 * Ensures consistency across all UI API routes
 * Must match backend/src/utils/orderStatusFilters.ts
 */

/**
 * Order statuses that should be excluded from sales metrics
 * These represent orders that are not completed sales:
 * - failed: Payment failed
 * - draft: Draft/unsubmitted orders
 * - pending: Pending payment/approval
 * - cancelled/canceled: Cancelled orders
 * - refunded/refund/returned: Refunded or returned orders
 */
export const EXCLUDED_ORDER_STATUSES = [
  'failed',
  'draft',
  'pending',
  'cancelled',
  'canceled',
  'refunded',
  'refund',
  'returned',
] as const;

/**
 * Generate SQL filter clause for excluded statuses
 * @param tableAlias - Table alias (e.g., 'o' for orders table)
 * @returns SQL WHERE clause fragment
 */
export function getExcludedStatusFilter(tableAlias: string = 'o'): string {
  const statusList = EXCLUDED_ORDER_STATUSES.map(s => `'${s}'`).join(', ');
  return `${tableAlias}.status NOT IN (${statusList})`;
}

/**
 * Check if a status should be excluded from metrics
 */
export function isExcludedStatus(status: string | null | undefined): boolean {
  if (!status) return false;
  const normalized = status.toLowerCase().trim();
  return EXCLUDED_ORDER_STATUSES.includes(normalized as any);
}

