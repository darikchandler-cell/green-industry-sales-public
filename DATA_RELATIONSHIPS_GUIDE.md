# Data Relationships Guide

This document explains how all data in your database connects and can be queried together.

## Database Schema Overview

Your database has a well-structured relational schema that connects:

- **Stores** → **Orders** → **Order Items** → **SKUs**
- **Customers** → **Orders** → **Order Items** → **SKUs**
- **SKUs** → **Price History** (COGS & Pricing)
- **Orders** → **Shipping Costs** (for margin calculations)

---

## 1. Orders and Stores Relationship

**Question:** Which store did each order come from?

### Relationship
- `orders.store_id` → `stores.id` (Foreign Key)
- Every order **must** belong to a store
- Stores can have multiple orders

### Query Example
```sql
SELECT 
  o.id AS order_id,
  o.order_number,
  o.placed_at,
  s.name AS store_name,
  s.platform AS store_platform,
  s.code AS store_code,
  o.total_gross AS order_total
FROM orders o
JOIN stores s ON s.id = o.store_id
WHERE o.placed_at >= '2024-01-01'
ORDER BY o.placed_at DESC;
```

### What You Can Answer
- ✅ Orders by store/platform (WooCommerce, Shopify, Amazon, Walmart)
- ✅ Revenue per store
- ✅ Order count per store
- ✅ Which platform performs best

---

## 2. Customers and Orders Relationship

**Question:** What did each customer order?

### Relationship
- `orders.customer_id` → `customers.id` (Foreign Key, nullable)
- A customer can have multiple orders
- Orders can exist without a customer_id (guest orders)

### Query Example
```sql
SELECT 
  c.id AS customer_id,
  c.email,
  c.first_name,
  c.last_name,
  o.id AS order_id,
  o.order_number,
  o.placed_at,
  o.total_gross,
  s.name AS store_name
FROM customers c
JOIN orders o ON o.customer_id = c.id
JOIN stores s ON s.id = o.store_id
WHERE o.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered')
ORDER BY c.id, o.placed_at DESC;
```

### What You Can Answer
- ✅ All orders for a specific customer
- ✅ Customer lifetime value (sum of all their orders)
- ✅ Customer order history
- ✅ Top customers by revenue
- ✅ Customer purchase frequency

### Customer Revenue Calculation
```sql
-- Total revenue per customer (ALWAYS use orders.total_gross, not customers.total_revenue)
SELECT 
  c.id,
  c.email,
  c.first_name,
  c.last_name,
  COUNT(DISTINCT o.id) AS total_orders,
  SUM(o.total_gross) AS total_revenue
FROM customers c
JOIN orders o ON o.customer_id = c.id
WHERE o.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered')
GROUP BY c.id, c.email, c.first_name, c.last_name
ORDER BY total_revenue DESC;
```

---

## 3. SKUs and Orders Relationship

**Question:** How many orders contain a SKU, what quantity was sold, and when?

### Relationship
- `order_items.order_id` → `orders.id` (Foreign Key)
- `order_items.normalized_sku` → `sku_catalog.normalized_sku` (Foreign Key)
- Each order can have multiple items (SKUs)
- Each SKU can appear in multiple orders

### Query Example: SKU Sales Analysis
```sql
SELECT 
  oi.normalized_sku,
  sc.title AS sku_title,
  sc.category AS sku_category,
  COUNT(DISTINCT o.id) AS order_count,        -- How many orders have this SKU
  SUM(oi.quantity) AS total_quantity_sold,    -- Total units sold
  SUM(oi.line_total) AS total_revenue,        -- Total revenue from this SKU
  MIN(o.placed_at) AS first_sale_date,
  MAX(o.placed_at) AS last_sale_date
FROM order_items oi
JOIN orders o ON o.id = oi.order_id
LEFT JOIN sku_catalog sc ON sc.normalized_sku = oi.normalized_sku
WHERE o.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered')
GROUP BY oi.normalized_sku, sc.title, sc.category
ORDER BY total_quantity_sold DESC;
```

### What You Can Answer
- ✅ How many orders contain a specific SKU
- ✅ Total quantity sold per SKU
- ✅ Revenue per SKU
- ✅ Best-selling SKUs
- ✅ SKU sales over time

---

## 4. Date-Based Queries

**Question:** How many units sold on a specific date? Who were the customers?

### Query Example: Sales on a Specific Date
```sql
SELECT 
  DATE(o.placed_at) AS sale_date,
  COUNT(DISTINCT o.id) AS order_count,
  COUNT(DISTINCT o.customer_id) AS unique_customers,
  SUM(oi.quantity) AS total_units_sold,
  SUM(oi.line_total) AS total_revenue,
  -- List of customers who ordered
  STRING_AGG(DISTINCT COALESCE(c.email, o.customer_email), ', ') AS customer_emails
FROM orders o
JOIN order_items oi ON oi.order_id = o.id
LEFT JOIN customers c ON c.id = o.customer_id
WHERE DATE(o.placed_at) = '2024-01-15'  -- Specific date
  AND o.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered')
GROUP BY DATE(o.placed_at);
```

### Query Example: Daily Sales with Customer Details
```sql
SELECT 
  DATE(o.placed_at) AS sale_date,
  COUNT(DISTINCT o.id) AS order_count,
  COUNT(DISTINCT o.customer_id) AS unique_customers,
  SUM(oi.quantity) AS total_units_sold,
  SUM(oi.line_total) AS total_revenue,
  -- Customer details
  JSON_AGG(
    DISTINCT JSONB_BUILD_OBJECT(
      'customer_id', c.id,
      'email', COALESCE(c.email, o.customer_email),
      'name', COALESCE(c.first_name || ' ' || c.last_name, o.customer_name),
      'order_id', o.id,
      'order_total', o.total_gross
    )
  ) AS customers
FROM orders o
JOIN order_items oi ON oi.order_id = o.id
LEFT JOIN customers c ON c.id = o.customer_id
WHERE o.placed_at >= '2024-01-01'
  AND o.placed_at <= '2024-01-31'
  AND o.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered')
GROUP BY DATE(o.placed_at)
ORDER BY sale_date DESC;
```

### What You Can Answer
- ✅ Sales volume on any date
- ✅ Which customers ordered on a specific date
- ✅ Daily/weekly/monthly sales trends
- ✅ Date range comparisons

---

## 5. Price Margin Analysis

**Question:** What's the profit margin for each SKU and order?

### Relationship
- `order_items.normalized_sku` → `sku_price_history.normalized_sku`
- `sku_price_history` has time-based COGS (cost_of_goods)
- Margin = Revenue - COGS

### Query Example: SKU Profitability
```sql
SELECT 
  oi.normalized_sku,
  sc.title AS sku_title,
  SUM(oi.quantity) AS units_sold,
  SUM(oi.line_total) AS revenue,
  SUM(
    COALESCE(
      (
        SELECT sph.cost_of_goods
        FROM sku_price_history sph
        WHERE sph.normalized_sku = oi.normalized_sku
          AND sph.effective_from <= o.placed_at
          AND (sph.effective_to IS NULL OR sph.effective_to > o.placed_at)
        ORDER BY sph.effective_from DESC
        LIMIT 1
      ),
      0
    ) * oi.quantity
  ) AS total_cogs,
  SUM(oi.line_total) - SUM(
    COALESCE(
      (
        SELECT sph.cost_of_goods
        FROM sku_price_history sph
        WHERE sph.normalized_sku = oi.normalized_sku
          AND sph.effective_from <= o.placed_at
          AND (sph.effective_to IS NULL OR sph.effective_to > o.placed_at)
        ORDER BY sph.effective_from DESC
        LIMIT 1
      ),
      0
    ) * oi.quantity
  ) AS gross_profit,
  CASE 
    WHEN SUM(oi.line_total) > 0 
    THEN (
      (SUM(oi.line_total) - SUM(
        COALESCE(
          (
            SELECT sph.cost_of_goods
            FROM sku_price_history sph
            WHERE sph.normalized_sku = oi.normalized_sku
              AND sph.effective_from <= o.placed_at
              AND (sph.effective_to IS NULL OR sph.effective_to > o.placed_at)
            ORDER BY sph.effective_from DESC
            LIMIT 1
          ),
          0
        ) * oi.quantity
      )) / SUM(oi.line_total) * 100
    )
    ELSE 0
  END AS margin_percent
FROM orders o
JOIN order_items oi ON oi.order_id = o.id
LEFT JOIN sku_catalog sc ON sc.normalized_sku = oi.normalized_sku
WHERE o.placed_at >= '2024-01-01'
  AND o.placed_at <= '2024-12-31'
  AND o.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered')
GROUP BY oi.normalized_sku, sc.title
ORDER BY gross_profit DESC;
```

### Query Example: Order-Level Margin (including shipping)
```sql
SELECT 
  o.id AS order_id,
  o.order_number,
  o.placed_at,
  s.name AS store_name,
  c.email AS customer_email,
  o.total_gross AS order_revenue,
  -- Product COGS
  SUM(
    COALESCE(
      (
        SELECT sph.cost_of_goods
        FROM sku_price_history sph
        WHERE sph.normalized_sku = oi.normalized_sku
          AND sph.effective_from <= o.placed_at
          AND (sph.effective_to IS NULL OR sph.effective_to > o.placed_at)
        ORDER BY sph.effective_from DESC
        LIMIT 1
      ),
      0
    ) * oi.quantity
  ) AS product_cogs,
  -- Shipping costs
  COALESCE(o.shipping_cost_actual, 0) AS shipping_cost,
  COALESCE(o.total_shipping, 0) AS shipping_revenue,
  COALESCE(o.shipping_profit, 0) AS shipping_profit,
  -- Total margin
  o.total_gross - SUM(
    COALESCE(
      (
        SELECT sph.cost_of_goods
        FROM sku_price_history sph
        WHERE sph.normalized_sku = oi.normalized_sku
          AND sph.effective_from <= o.placed_at
          AND (sph.effective_to IS NULL OR sph.effective_to > o.placed_at)
        ORDER BY sph.effective_from DESC
        LIMIT 1
      ),
      0
    ) * oi.quantity
  ) - COALESCE(o.shipping_cost_actual, 0) AS net_profit
FROM orders o
JOIN stores s ON s.id = o.store_id
LEFT JOIN customers c ON c.id = o.customer_id
JOIN order_items oi ON oi.order_id = o.id
WHERE o.placed_at >= '2024-01-01'
  AND o.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered')
GROUP BY o.id, o.order_number, o.placed_at, s.name, c.email, 
         o.total_gross, o.shipping_cost_actual, o.total_shipping, o.shipping_profit
ORDER BY o.placed_at DESC;
```

### What You Can Answer
- ✅ Profit margin per SKU
- ✅ Profit margin per order
- ✅ Most profitable products
- ✅ Margin trends over time
- ✅ Store/platform profitability comparison

---

## 6. Complete Relationship Query: Full Order Details

**Question:** Get everything about an order - store, customer, items, SKUs, quantities, prices, margins

### Comprehensive Query
```sql
SELECT 
  -- Order Info
  o.id AS order_id,
  o.order_number,
  o.placed_at,
  o.status,
  o.total_gross AS order_total,
  
  -- Store Info
  s.id AS store_id,
  s.name AS store_name,
  s.platform AS store_platform,
  s.code AS store_code,
  
  -- Customer Info
  c.id AS customer_id,
  COALESCE(c.email, o.customer_email) AS customer_email,
  COALESCE(c.first_name || ' ' || c.last_name, o.customer_name) AS customer_name,
  c.company AS customer_company,
  
  -- Order Items (SKUs)
  JSON_AGG(
    JSONB_BUILD_OBJECT(
      'item_id', oi.id,
      'raw_sku', oi.raw_sku,
      'normalized_sku', oi.normalized_sku,
      'title', oi.title,
      'quantity', oi.quantity,
      'price_per_unit', oi.price_per_unit,
      'line_total', oi.line_total,
      'cogs', (
        SELECT sph.cost_of_goods
        FROM sku_price_history sph
        WHERE sph.normalized_sku = oi.normalized_sku
          AND sph.effective_from <= o.placed_at
          AND (sph.effective_to IS NULL OR sph.effective_to > o.placed_at)
        ORDER BY sph.effective_from DESC
        LIMIT 1
      ),
      'item_profit', oi.line_total - (
        COALESCE(
          (
            SELECT sph.cost_of_goods
            FROM sku_price_history sph
            WHERE sph.normalized_sku = oi.normalized_sku
              AND sph.effective_from <= o.placed_at
              AND (sph.effective_to IS NULL OR sph.effective_to > o.placed_at)
            ORDER BY sph.effective_from DESC
            LIMIT 1
          ),
          0
        ) * oi.quantity
      )
    )
  ) AS items,
  
  -- Shipping
  o.total_shipping AS shipping_revenue,
  o.shipping_cost_actual AS shipping_cost,
  o.shipping_profit,
  
  -- Totals
  SUM(
    COALESCE(
      (
        SELECT sph.cost_of_goods
        FROM sku_price_history sph
        WHERE sph.normalized_sku = oi.normalized_sku
          AND sph.effective_from <= o.placed_at
          AND (sph.effective_to IS NULL OR sph.effective_to > o.placed_at)
        ORDER BY sph.effective_from DESC
        LIMIT 1
      ),
      0
    ) * oi.quantity
  ) AS total_product_cogs,
  o.total_gross - SUM(
    COALESCE(
      (
        SELECT sph.cost_of_goods
        FROM sku_price_history sph
        WHERE sph.normalized_sku = oi.normalized_sku
          AND sph.effective_from <= o.placed_at
          AND (sph.effective_to IS NULL OR sph.effective_to > o.placed_at)
        ORDER BY sph.effective_from DESC
        LIMIT 1
      ),
      0
    ) * oi.quantity
  ) - COALESCE(o.shipping_cost_actual, 0) AS net_profit
FROM orders o
JOIN stores s ON s.id = o.store_id
LEFT JOIN customers c ON c.id = o.customer_id
JOIN order_items oi ON oi.order_id = o.id
WHERE o.id = 12345  -- Specific order ID
GROUP BY o.id, o.order_number, o.placed_at, o.status, o.total_gross,
         s.id, s.name, s.platform, s.code,
         c.id, c.email, c.first_name, c.last_name, c.company,
         o.customer_email, o.customer_name,
         o.total_shipping, o.shipping_cost_actual, o.shipping_profit;
```

---

## Key Relationships Summary

| Relationship | Foreign Key | Query Path |
|-------------|-------------|------------|
| **Order → Store** | `orders.store_id` → `stores.id` | `JOIN stores s ON s.id = o.store_id` |
| **Order → Customer** | `orders.customer_id` → `customers.id` | `LEFT JOIN customers c ON c.id = o.customer_id` |
| **Order → Order Items** | `order_items.order_id` → `orders.id` | `JOIN order_items oi ON oi.order_id = o.id` |
| **Order Item → SKU** | `order_items.normalized_sku` → `sku_catalog.normalized_sku` | `LEFT JOIN sku_catalog sc ON sc.normalized_sku = oi.normalized_sku` |
| **SKU → Price History** | `sku_price_history.normalized_sku` → `sku_catalog.normalized_sku` | Subquery with date matching |

---

## Important Notes

1. **Order Status Filtering**: Always filter by status when calculating revenue:
   ```sql
   WHERE o.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered')
   ```

2. **Revenue Calculation**: Always use `SUM(orders.total_gross)`, NOT `customers.total_revenue` (which may be stale)

3. **COGS Lookup**: Use time-based lookup from `sku_price_history` matching the order date:
   ```sql
   WHERE sph.effective_from <= o.placed_at
     AND (sph.effective_to IS NULL OR sph.effective_to > o.placed_at)
   ```

4. **Shipping Profit**: Already calculated in `orders.shipping_profit` = `total_shipping - shipping_cost_actual`

5. **Guest Orders**: Some orders may not have `customer_id` - use `LEFT JOIN` and fallback to `orders.customer_email`

---

## Common Query Patterns

### Pattern 1: Store Performance
```sql
SELECT s.name, COUNT(DISTINCT o.id) AS orders, SUM(oi.line_total) AS revenue
FROM stores s
JOIN orders o ON o.store_id = s.id
JOIN order_items oi ON oi.order_id = o.id
WHERE o.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered')
GROUP BY s.id, s.name;
```

### Pattern 2: Customer Analysis
```sql
SELECT c.email, COUNT(DISTINCT o.id) AS orders, SUM(o.total_gross) AS revenue
FROM customers c
JOIN orders o ON o.customer_id = c.id
WHERE o.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered')
GROUP BY c.id, c.email;
```

### Pattern 3: SKU Performance
```sql
SELECT oi.normalized_sku, SUM(oi.quantity) AS units, SUM(oi.line_total) AS revenue
FROM order_items oi
JOIN orders o ON o.id = oi.order_id
WHERE o.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered')
GROUP BY oi.normalized_sku;
```

### Pattern 4: Date-Based Analysis
```sql
SELECT DATE(o.placed_at) AS date, COUNT(DISTINCT o.id) AS orders, SUM(oi.quantity) AS units
FROM orders o
JOIN order_items oi ON oi.order_id = o.id
WHERE o.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered')
GROUP BY DATE(o.placed_at)
ORDER BY date DESC;
```

---

## Next Steps

All these relationships are already implemented in your API endpoints. You can:

1. **Use the AI SQL Generator** in your dashboard to ask natural language questions
2. **Use existing API endpoints** for common queries:
   - `/api/metrics/summary` - Overall metrics
   - `/api/metrics/profitability` - Profit analysis
   - `/api/metrics/skus-profitability` - SKU-level profit
   - `/api/stores/[id]/metrics` - Store-specific metrics
   - `/api/customers/[id]/orders` - Customer orders

3. **Query directly** using the patterns above if you need custom analysis

