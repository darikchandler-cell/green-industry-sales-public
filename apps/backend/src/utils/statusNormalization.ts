/**
 * Status Normalization Utility
 * 
 * Normalizes order statuses across all platforms to a common set:
 * - 'paid': Order is completed/paid (WooCommerce 'completed', Shopify 'paid' + 'fulfilled', etc.)
 * - 'processing': Order is being processed
 * - 'pending': Order is pending payment/confirmation
 * - 'cancelled': Order was cancelled
 * - 'refunded': Order was refunded
 * - 'failed': Order failed
 */

export type NormalizedStatus = 'paid' | 'processing' | 'pending' | 'cancelled' | 'refunded' | 'failed' | 'on_hold';

/**
 * Normalize WooCommerce status to common status
 */
export function normalizeWooCommerceStatus(status: string): NormalizedStatus {
  const normalized = status.toLowerCase();
  const statusMap: Record<string, NormalizedStatus> = {
    'pending': 'pending',
    'processing': 'processing',
    'on-hold': 'on_hold',
    'completed': 'paid', // WooCommerce 'completed' = paid/completed order
    'cancelled': 'cancelled',
    'refunded': 'refunded',
    'failed': 'failed',
  };
  
  return statusMap[normalized] || 'pending';
}

/**
 * Normalize Shopify status to common status
 * Shopify uses financial_status + fulfillment_status
 */
export function normalizeShopifyStatus(financialStatus: string, fulfillmentStatus: string | null): NormalizedStatus {
  const financial = financialStatus.toLowerCase();
  const fulfillment = fulfillmentStatus?.toLowerCase() || '';
  
  // Paid and fulfilled = completed order
  if (financial === 'paid' && fulfillment === 'fulfilled') {
    return 'paid';
  }
  // Paid but not fulfilled = processing
  if (financial === 'paid') {
    return 'processing';
  }
  if (financial === 'pending') {
    return 'pending';
  }
  if (financial === 'refunded') {
    return 'refunded';
  }
  if (financial === 'voided') {
    return 'cancelled';
  }
  
  return 'pending';
}

/**
 * Normalize Amazon status to common status
 */
export function normalizeAmazonStatus(status: string): NormalizedStatus {
  const normalized = status.toLowerCase();
  const statusMap: Record<string, NormalizedStatus> = {
    'pending': 'pending',
    'unshipped': 'processing',
    'partiallyshipped': 'processing',
    'shipped': 'paid', // Amazon 'shipped' = completed order
    'canceled': 'cancelled',
    'unfulfillable': 'cancelled',
  };
  
  return statusMap[normalized] || 'pending';
}

/**
 * Normalize Walmart status to common status
 */
export function normalizeWalmartStatus(status: string): NormalizedStatus {
  const normalized = status.toLowerCase();
  const statusMap: Record<string, NormalizedStatus> = {
    'created': 'pending',
    'acknowledged': 'processing',
    'shipped': 'paid', // Walmart 'shipped' = completed order
    'delivered': 'paid', // Walmart 'delivered' = completed order
    'cancelled': 'cancelled',
    'canceled': 'cancelled',
  };
  
  return statusMap[normalized] || 'pending';
}

/**
 * Get display label for normalized status
 */
export function getStatusDisplayLabel(status: NormalizedStatus): string {
  const labels: Record<NormalizedStatus, string> = {
    'paid': 'Paid',
    'processing': 'Processing',
    'pending': 'Pending',
    'cancelled': 'Cancelled',
    'refunded': 'Refunded',
    'failed': 'Failed',
    'on_hold': 'On Hold',
  };
  
  return labels[status] || status;
}

/**
 * Check if a status represents a paid/completed order
 */
export function isPaidStatus(status: string): boolean {
  const normalized = status.toLowerCase();
  return normalized === 'paid' || 
         normalized === 'completed' || 
         normalized === 'shipped' || 
         normalized === 'delivered' ||
         normalized === 'fulfilled';
}

