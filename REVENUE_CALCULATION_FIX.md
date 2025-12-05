# Revenue Calculation Fix

## Issue Identified
The dashboard was showing incorrect revenue ($26,600) when more data had been imported. The root cause was **inconsistent revenue calculation methods** across different API endpoints.

## Problems Found

### 1. **Inconsistent Revenue Calculation**
- **Summary API** was using `SUM(total_gross)` from `orders` table
- **Profitability API** was using `SUM(oi.line_total)` from `order_items` table
- These methods can produce different results if:
  - `total_gross` is NULL or 0 for some orders
  - Orders exist without order_items
  - Data sync issues between orders and order_items

### 2. **Missing Status Filters**
- Trends API was missing `'refunded', 'refund', 'returned'` from status exclusions
- This could include refunded orders in revenue calculations

## Fixes Applied

### 1. **Summary API (`/api/metrics/summary/route.ts`)**
- ✅ Changed from `SUM(total_gross)` to `SUM(oi.line_total)` from `order_items`
- ✅ Uses `INNER JOIN` to ensure we only count orders with items
- ✅ Consistent with Profitability API calculation method
- ✅ More accurate as it counts actual item revenue

### 2. **Trends API (`/api/metrics/trends/route.ts`)**
- ✅ Added missing status exclusions: `'refunded', 'refund', 'returned'`
- ✅ Changed to `INNER JOIN` for consistency
- ✅ Now matches the same filtering logic as other APIs

## Why `line_total` is More Accurate

1. **Granular**: `line_total` represents actual item revenue per line item
2. **Consistent**: All profitability calculations use `line_total`
3. **Accurate**: Doesn't rely on `total_gross` which might be NULL or incorrect
4. **Complete**: Sum of all `line_total` = total product revenue

## Expected Results

After these fixes:
- ✅ Revenue should match across all dashboard metrics
- ✅ Revenue should reflect all imported orders (with items)
- ✅ Refunded/cancelled orders properly excluded
- ✅ Consistent calculations across Summary, Profitability, and Trends APIs

## Verification Steps

1. Refresh the dashboard
2. Check that Total Revenue matches expected value based on imported data
3. Verify revenue is consistent across:
   - Stats Cards (Total Revenue)
   - Profitability metrics
   - Revenue Chart
   - Trends data

## Notes

- Orders without `order_items` will not be counted in revenue (this is correct behavior)
- If `total_gross` was being used and was NULL/0, those orders are now properly counted via `line_total`
- Custom orders are still handled separately via `custom_orders` table

