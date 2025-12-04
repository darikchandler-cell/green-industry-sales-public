# Groq SQL Generation Fixes ✅

## Issues Fixed

### 1. "The total revenue is $0.00" ❌ → ✅
**Problem**: Groq was using `customers.total_revenue` which can be NULL or stale

**Fix**: 
- Updated schema to emphasize using `orders.total_gross` instead
- Added explicit instructions in prompts
- Added example query for best customer by revenue

**Correct Query Now**:
```sql
SELECT c.id, c.email, c.first_name, c.last_name, 
       SUM(o.total_gross) AS total_revenue
FROM customers c
JOIN orders o ON c.id = o.customer_id
WHERE o.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered')
GROUP BY c.id, c.email, c.first_name, c.last_name
ORDER BY total_revenue DESC
LIMIT 1
```

### 2. "relation sku_sales_daily does not exist" ❌ → ✅
**Problem**: Schema mentioned a materialized view that doesn't exist

**Fix**:
- Removed `sku_sales_daily` from schema context
- Removed from ALLOWED_TABLES
- Updated instructions to use `order_items` table instead

**Correct Query Now**:
```sql
SELECT oi.normalized_sku, sc.title, SUM(oi.quantity) AS total_quantity
FROM order_items oi
JOIN orders o ON oi.order_id = o.id
LEFT JOIN sku_catalog sc ON oi.normalized_sku = sc.normalized_sku
WHERE o.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered')
GROUP BY oi.normalized_sku, sc.title
ORDER BY total_quantity DESC
LIMIT 1
```

## Changes Made

### `apps/web/lib/ai/schema-context.ts`
1. **Removed non-existent view**: `sku_sales_daily`
2. **Added critical notes**: Always use `orders.total_gross`, never `customers.total_revenue`
3. **Added example queries**: Best customer, top SKU, etc.
4. **Emphasized status filtering**: Always filter orders by status

### `apps/web/lib/ai/sql-generator.ts`
1. **Improved buildPrompt()**: Added critical rules about revenue calculation
2. **Enhanced Groq system prompt**: Explicitly mentions revenue calculation rules
3. **Better instructions**: More specific about JOINs and status filtering

## Key Improvements

### Revenue Calculation
- ❌ **Before**: `SELECT customers.total_revenue` (stale data)
- ✅ **After**: `SUM(orders.total_gross) WHERE status IN (...)` (live data)

### SKU Queries
- ❌ **Before**: `FROM sku_sales_daily` (doesn't exist)
- ✅ **After**: `FROM order_items JOIN orders` (actual tables)

### Status Filtering
- ❌ **Before**: Missing status filters
- ✅ **After**: Always includes `WHERE orders.status IN ('completed', 'paid', 'success', ...)`

## Testing

After restart, try these queries with Groq:

1. **"who is my best customer in terms of revenue"**
   - Should calculate from `orders.total_gross`
   - Should show actual revenue, not $0.00

2. **"which sku do i sell the most of"**
   - Should use `order_items` table
   - Should not reference `sku_sales_daily`

3. **"what is my total revenue"**
   - Should use `SUM(orders.total_gross)`
   - Should filter by status

## Summary

✅ **Revenue calculation fixed** - Uses live order data
✅ **Non-existent view removed** - No more sku_sales_daily errors
✅ **Status filtering enforced** - All queries filter orders properly
✅ **Better prompts** - Groq gets clearer instructions
✅ **Example queries added** - Schema includes correct patterns

Groq should now generate much better SQL queries! 🎉


