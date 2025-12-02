/**
 * Database Schema Context for AI
 * Provides schema information to help AI generate accurate SQL queries
 */

export const DATABASE_SCHEMA = `
Database Schema for Sales Intelligence Platform:

TABLES:
1. stores (id, code, name, platform, is_active, created_at)
   - Stores sales channels (woocommerce, shopify, amazon, walmart, stripe)

2. customers (id, email, phone, first_name, last_name, company, 
             billing_country, billing_state, billing_city, billing_postcode,
             shipping_country, shipping_state, shipping_city, shipping_postcode,
             total_orders, total_revenue, first_order_date, last_order_date,
             created_at, updated_at)
   - Customer information and aggregated stats

3. orders (id, store_id, customer_id, external_order_id, order_number, 
          status, placed_at, updated_at, currency, total_gross, total_tax,
          total_shipping, total_discount, shipping_cost_actual, shipping_profit,
          customer_email, customer_name, shipping_country, shipping_state,
          shipping_city, shipping_postcode, created_at, updated_row_at)
   - Order information
   - status values: 'completed', 'processing', 'shipped', 'delivered', 
     'success', 'successful', 'paid', 'refunded', 'refund', 'cancelled', 
     'canceled', 'returned', 'failed', 'draft', 'pending'

4. order_items (id, order_id, raw_sku, normalized_sku, title, quantity,
               price_per_unit, line_subtotal, line_total, created_at)
   - Individual items in orders

5. sku_catalog (id, normalized_sku, raw_example_sku, title, category,
               created_at, updated_at)
   - Canonical SKU catalog

6. sku_aliases (id, raw_sku, normalized_sku, created_at)
   - Maps raw SKUs to normalized SKUs

7. sku_price_history (id, normalized_sku, effective_from, effective_to,
                     cost_of_goods, list_price, source, created_at)
   - Versioned COGS and pricing history

8. custom_orders (id, customer_id, stripe_payment_intent_id, stripe_invoice_id,
                 stripe_payment_link_id, order_type, status, placed_at, paid_at,
                 currency, total_customer_paid, total_custom_paid, description,
                 customer_email, customer_name, customer_phone, shipping_country,
                 shipping_state, shipping_city, shipping_postcode, metadata,
                 created_at, updated_at)
   - Stripe paylinks and invoices
   - order_type: 'paylink' | 'invoice'
   - status: 'paid' | 'pending' | 'failed' | 'refunded'

9. sync_log (id, run_type, started_at, finished_at, status, details)
   - Sync operation logs

10. sync_checkpoint (id, store_id, last_synced_at)
    - Last sync time per store

IMPORTANT NOTES:
- customers.total_revenue is an aggregated field that may be stale - ALWAYS calculate revenue from orders.total_gross instead
- For revenue queries, use: SUM(orders.total_gross) WHERE orders.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered')
- For customer revenue, JOIN orders to customers and SUM orders.total_gross, don't use customers.total_revenue
- For SKU sales, use order_items table with normalized_sku, not any materialized views
- Always filter orders by status: WHERE orders.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered')

COMMON QUERIES:
- Customer revenue: JOIN customers c ON orders.customer_id = c.id, then SUM(orders.total_gross) WHERE orders.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered')
- Best customer by revenue: SELECT c.id, c.email, c.first_name, c.last_name, SUM(o.total_gross) AS total_revenue FROM customers c JOIN orders o ON c.id = o.customer_id WHERE o.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered') GROUP BY c.id, c.email, c.first_name, c.last_name ORDER BY total_revenue DESC LIMIT 1
- Top 10 customers by revenue: SELECT c.id, c.email, c.first_name, c.last_name, SUM(o.total_gross) AS total_revenue FROM customers c JOIN orders o ON c.id = o.customer_id WHERE o.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered') GROUP BY c.id, c.email, c.first_name, c.last_name ORDER BY total_revenue DESC LIMIT 10
- Top SKU by quantity: SELECT oi.normalized_sku, sc.title, SUM(oi.quantity) AS total_quantity FROM order_items oi JOIN orders o ON oi.order_id = o.id LEFT JOIN sku_catalog sc ON oi.normalized_sku = sc.normalized_sku WHERE o.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered') GROUP BY oi.normalized_sku, sc.title ORDER BY total_quantity DESC LIMIT 1
- Revenue: Always use SUM(orders.total_gross) with status filter, never use customers.total_revenue
- Profit: revenue - COGS (from sku_price_history)
- Orders: COUNT(DISTINCT orders.id) WHERE orders.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered')
- Units: SUM(order_items.quantity) JOIN orders WHERE orders.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered')
- Date filtering: orders.placed_at >= date AND orders.placed_at <= date
`;

export const ALLOWED_TABLES = [
  'stores',
  'customers',
  'orders',
  'order_items',
  'sku_catalog',
  'sku_aliases',
  'sku_price_history',
  'custom_orders',
  'sync_log',
  'sync_checkpoint',
];

export const FORBIDDEN_KEYWORDS = [
  'DROP',
  'DELETE',
  'INSERT',
  'UPDATE',
  'ALTER',
  'CREATE',
  'TRUNCATE',
  'GRANT',
  'REVOKE',
];

export function validateSQLQuery(sql: string): { valid: boolean; error?: string } {
  const upperSQL = sql.toUpperCase().trim();

  // Only allow SELECT statements
  if (!upperSQL.startsWith('SELECT')) {
    return { valid: false, error: 'Only SELECT queries are allowed' };
  }

  // Check for forbidden keywords
  for (const keyword of FORBIDDEN_KEYWORDS) {
    if (upperSQL.includes(keyword)) {
      return { valid: false, error: `Forbidden keyword detected: ${keyword}` };
    }
  }

  // Check for semicolons (potential SQL injection)
  if (sql.includes(';')) {
    return { valid: false, error: 'Semicolons are not allowed' };
  }

  return { valid: true };
}

