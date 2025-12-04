# Data Integrity & Sync Status Guide

This document explains what data relationships might be missing and what needs to be synced.

## Quick Check

Run the data integrity check to see what's missing:

```bash
cd apps/backend
npm run check:integrity
```

This will show you:
- Orders without customer_id (that could be backfilled)
- Orders without shipping costs
- Order items without COGS
- Stale materialized views
- Stale customer stats
- Any orphaned data

---

## Potential Missing Relationships

### 1. Orders Without Customer_ID ⚠️

**Issue**: Some orders may have `customer_email` but no `customer_id` link.

**Why this happens**:
- Orders synced before `customer_id` column was added
- Guest orders (no email/name provided)
- Customer matching failed during sync

**Impact**: 
- Can't easily query "all orders for customer X"
- Customer lifetime value calculations incomplete
- Customer segmentation less accurate

**Fix**: 
- The sync process now automatically creates/finds customers
- For existing orders, run: `npm run backfill:customer-ids`
- Or use the master fix: `npm run fix:data-issues`

**Query to check**:
```sql
SELECT COUNT(*) 
FROM orders 
WHERE customer_id IS NULL AND customer_email IS NOT NULL;
```

---

### 2. Orders Without Shipping Costs 📦

**Issue**: Orders have `total_shipping` (what customer paid) but no `shipping_cost_actual` (actual cost).

**Why this happens**:
- Shippo sync hasn't run yet
- Shipping label wasn't created in Shippo
- Order synced before Shippo integration

**Impact**:
- Can't calculate shipping profit margin
- Total profit calculations incomplete

**Fix**: Run Shippo sync
```bash
cd apps/backend
npm run sync:shippo
```

**Query to check**:
```sql
SELECT COUNT(*) 
FROM orders 
WHERE total_shipping > 0 AND shipping_cost_actual IS NULL;
```

---

### 3. Order Items Without COGS 💰

**Issue**: Order items have revenue but no COGS (cost of goods sold).

**Why this happens**:
- COGS data not imported yet
- SKU not in pricing table
- Order synced before COGS import

**Impact**:
- Can't calculate profit margins
- SKU profitability analysis incomplete

**Fix**: 
1. Import COGS data: `npm run import:cogs`
2. Backfill existing orders: `npm run backfill:cogs`

**Query to check**:
```sql
SELECT COUNT(*) 
FROM order_items oi
JOIN orders o ON o.id = oi.order_id
WHERE oi.line_total > 0
AND NOT EXISTS (
  SELECT 1 FROM sku_price_history sph
  WHERE sph.normalized_sku = oi.normalized_sku
  AND sph.effective_from <= o.placed_at
  AND (sph.effective_to IS NULL OR sph.effective_to > o.placed_at)
);
```

---

### 4. Stale Materialized View 📊

**Issue**: The `sku_sales_daily` materialized view hasn't been refreshed after new orders.

**Why this matters**:
- Materialized views cache query results for performance
- If not refreshed, they show stale data
- Daily sales reports may be incomplete

**Impact**:
- Slower queries (can't use cached view)
- Potentially stale daily sales data

**Fix**: Refresh the view
```sql
REFRESH MATERIALIZED VIEW CONCURRENTLY sku_sales_daily;
```

**When to refresh**:
- After order sync completes
- Daily (can be automated via EventBridge/Lambda)
- Before running daily sales reports

**Query to check**:
```sql
SELECT 
  MAX(stat_last_updated) as last_refresh,
  (SELECT MAX(placed_at) FROM orders) as latest_order
FROM pg_stat_user_tables 
WHERE relname = 'sku_sales_daily';
```

---

### 5. Stale Customer Stats 👥

**Issue**: `customers.total_revenue` and `customers.total_orders` don't match actual order data.

**Why this happens**:
- Customer stats are denormalized (cached for performance)
- Not updated when orders are synced/updated
- May be out of sync after bulk imports

**Impact**:
- Customer lists show incorrect revenue
- Top customer rankings may be wrong
- Customer segmentation inaccurate

**Fix**: Recalculate customer stats
```bash
cd apps/backend
npm run recalculate:customer-stats
# Or use the master fix script:
npm run fix:data-issues
```

**Note**: The system is designed to calculate revenue from `orders.total_gross` in queries, not from `customers.total_revenue`. But the cached stats are used for quick lookups.

**Query to check**:
```sql
SELECT COUNT(*) 
FROM customers c
WHERE ABS(
  COALESCE((
    SELECT SUM(o.total_gross) 
    FROM orders o 
    WHERE o.customer_id = c.id 
    AND o.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered')
  ), 0) - c.total_revenue
) > 0.01;
```

---

## Sync Status

### What Gets Synced Automatically

1. **Orders** (`npm run sync:orders`)
   - ✅ Creates/finds customers
   - ✅ Links orders to stores
   - ✅ Creates SKU catalog entries
   - ✅ Normalizes SKUs
   - ✅ Links order items to orders
   - ⚠️ Does NOT backfill customer_id for existing orders

2. **Shipping Costs** (`npm run sync:shippo`)
   - ✅ Updates `shipping_cost_actual`
   - ✅ Calculates `shipping_profit`
   - ⚠️ Only for orders with Shippo tracking

3. **Stripe Orders** (`npm run sync:stripe`)
   - ✅ Creates custom_orders
   - ✅ Links to customers
   - ✅ Updates customer stats

### What Needs Manual Sync

1. **COGS Data** (`npm run import:cogs`)
   - Import pricing from CSV
   - Creates `sku_price_history` entries

2. **COGS Backfill** (`npm run backfill:cogs`)
   - Backfills COGS for existing order items
   - Uses time-based lookup from `sku_price_history`

3. **Customer Stats** (`npm run recalculate:customer-stats`)
   - Recalculates `customers.total_revenue`
   - Recalculates `customers.total_orders`
   - Updates `first_order_date` and `last_order_date`

4. **Materialized View** (SQL)
   - `REFRESH MATERIALIZED VIEW CONCURRENTLY sku_sales_daily;`
   - Should run after order sync

---

## Recommended Sync Workflow

### Daily
1. Run order sync: `npm run sync:orders`
2. Run Shippo sync: `npm run sync:shippo`
3. Refresh materialized view: `REFRESH MATERIALIZED VIEW CONCURRENTLY sku_sales_daily;`

### Weekly
1. Recalculate customer stats: `npm run recalculate:customer-stats`
2. Check data integrity: `npm run check:integrity`

### As Needed
1. Import new COGS data: `npm run import:cogs`
2. Backfill COGS for new orders: `npm run backfill:cogs`

---

## Data Relationship Completeness

### ✅ Always Complete (Enforced by Foreign Keys)

- **Orders → Stores**: Every order has a `store_id` (required)
- **Order Items → Orders**: Every item has an `order_id` (required)
- **Order Items → SKU Catalog**: Every item has a `normalized_sku` (required)

### ⚠️ May Be Missing (Optional Relationships)

- **Orders → Customers**: `customer_id` is nullable (guest orders OK)
- **Order Items → COGS**: COGS may not exist for all SKUs
- **Orders → Shipping Costs**: Only if Shippo sync has run

### 📊 Performance Optimizations (May Be Stale)

- **Materialized View**: Needs periodic refresh
- **Customer Stats**: Denormalized, may need recalculation

---

## Checking Your Data

### Quick Health Check

```sql
-- Orders without customer (but have email - can be backfilled)
SELECT COUNT(*) 
FROM orders 
WHERE customer_id IS NULL AND customer_email IS NOT NULL;

-- Orders without shipping costs
SELECT COUNT(*) 
FROM orders 
WHERE total_shipping > 0 AND shipping_cost_actual IS NULL;

-- Order items without COGS
SELECT COUNT(*) 
FROM order_items oi
JOIN orders o ON o.id = oi.order_id
WHERE oi.line_total > 0
AND NOT EXISTS (
  SELECT 1 FROM sku_price_history sph
  WHERE sph.normalized_sku = oi.normalized_sku
  AND sph.effective_from <= o.placed_at
  AND (sph.effective_to IS NULL OR sph.effective_to > o.placed_at)
);

-- Materialized view staleness
SELECT 
  MAX(stat_last_updated) as last_refresh,
  (SELECT MAX(placed_at) FROM orders) as latest_order,
  (SELECT COUNT(*) FROM orders WHERE placed_at > MAX(stat_last_updated)) as orders_since_refresh
FROM pg_stat_user_tables 
WHERE relname = 'sku_sales_daily';
```

### Full Integrity Check

```bash
cd apps/backend
npm run check:integrity
```

This will show you:
- All missing relationships
- Sample data for each issue
- Recommended actions
- Summary of issues found

### Fix All Issues

Run the master fix script to address common issues:

```bash
cd apps/backend
# Preview what will be fixed (dry run)
npm run fix:data-issues:dry

# Apply all fixes
npm run fix:data-issues
```

This will:
1. Backfill customer_ids for orders with emails
2. Refresh the materialized view
3. Recalculate customer stats

Or fix individual issues:
- `npm run backfill:customer-ids` - Fix customer relationships
- `npm run backfill:cogs` - Backfill COGS data
- `npm run sync:shippo` - Sync shipping costs
- `npm run recalculate:customer-stats` - Update customer stats

---

## Summary

**Your data relationships are mostly complete**, but you may need to:

1. ✅ **Run syncs** for new data (orders, shipping, Stripe)
2. ⚠️ **Backfill COGS** if pricing data is available
3. 📊 **Refresh materialized view** periodically for performance
4. 👥 **Recalculate customer stats** if they seem stale

**Critical relationships are enforced by the database** (orders→stores, items→orders, items→SKUs), so you won't have orphaned data in those areas.

**Optional relationships** (customer_id, shipping costs, COGS) enhance analysis but don't break core functionality.

Run `npm run check:integrity` to see exactly what needs attention in your database!

